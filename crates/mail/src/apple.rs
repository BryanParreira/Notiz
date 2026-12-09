//! Reads the user's Mail.app through AppleScript, so Apple Mail accounts of any
//! provider work without a password or app-specific password in Notiz.
//!
//! Nothing user-controlled is ever spliced into a script except integers, and
//! address filtering happens in Rust after the fetch.

use std::process::Stdio;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::Duration;

use tokio::io::AsyncWriteExt;
use tokio::process::Command;

use crate::error::Error;
use crate::{MailBody, MailMessage};

pub(crate) const HOST: &str = "apple-mail";
const TIMEOUT: Duration = Duration::from_secs(45);
const MAX_LIMIT: usize = 100;
// Filtering by address scans a wider window than a plain "recent" list.
const SEARCH_WINDOW: usize = 150;
const MAX_SOURCE_BYTES: usize = 2 * 1024 * 1024;

const FIELD: char = '\u{1f}';
const RECORD: char = '\u{1e}';

pub(crate) fn is_apple(host: &str) -> bool {
    host == HOST
}

static LAUNCHED_BY_US: AtomicBool = AtomicBool::new(false);
static LAST_USE: AtomicU64 = AtomicU64::new(0);
// Mail.app is only needed while a script runs; leaving it open costs RAM.
const IDLE_QUIT_AFTER: Duration = Duration::from_secs(25);

fn now_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

async fn mail_running() -> bool {
    Command::new("/usr/bin/pgrep")
        .args(["-x", "Mail"])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .await
        .map(|s| s.success())
        .unwrap_or(false)
}

// Starts Mail hidden and without stealing focus, remembering whether we did so
// we never quit a Mail the user opened themselves.
async fn ensure_mail_hidden() {
    if mail_running().await {
        return;
    }
    let started = Command::new("/usr/bin/open")
        .args(["-g", "-j", "-a", "Mail"])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .await
        .map(|s| s.success())
        .unwrap_or(false);
    if started {
        LAUNCHED_BY_US.store(true, Ordering::SeqCst);
    }
}

async fn quit_mail_if_ours() {
    if !LAUNCHED_BY_US.swap(false, Ordering::SeqCst) || !mail_running().await {
        return;
    }
    let _ = Command::new("/usr/bin/osascript")
        .args(["-e", r#"tell application "Mail" to quit"#])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .await;
}

fn schedule_idle_quit() {
    let stamp = now_ms();
    LAST_USE.store(stamp, Ordering::SeqCst);
    tokio::spawn(async move {
        tokio::time::sleep(IDLE_QUIT_AFTER).await;
        if LAST_USE.load(Ordering::SeqCst) == stamp {
            quit_mail_if_ours().await;
        }
    });
}

/// Closes Mail on app exit when Notiz started it.
pub(crate) fn quit_on_exit() {
    if !LAUNCHED_BY_US.swap(false, Ordering::SeqCst) {
        return;
    }
    let _ = std::process::Command::new("/usr/bin/osascript")
        .args(["-e", r#"tell application "Mail" to quit"#])
        .output();
}

async fn run(script: String) -> Result<String, Error> {
    ensure_mail_hidden().await;
    LAST_USE.store(now_ms(), Ordering::SeqCst);
    let result = run_script(script).await;
    schedule_idle_quit();
    result
}

async fn run_script(script: String) -> Result<String, Error> {
    let mut child = Command::new("/usr/bin/osascript")
        .arg("-")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true)
        .spawn()
        .map_err(|e| Error::Imap(e.to_string()))?;

    let mut stdin = child
        .stdin
        .take()
        .ok_or_else(|| Error::Imap("could not start osascript".into()))?;
    stdin
        .write_all(script.as_bytes())
        .await
        .map_err(|e| Error::Imap(e.to_string()))?;
    drop(stdin);

    let output = tokio::time::timeout(TIMEOUT, child.wait_with_output())
        .await
        .map_err(|_| Error::Timeout)?
        .map_err(|e| Error::Imap(e.to_string()))?;

    if output.status.success() {
        return Ok(String::from_utf8_lossy(&output.stdout).into_owned());
    }

    let stderr = String::from_utf8_lossy(&output.stderr);
    if stderr.contains("-1743") || stderr.contains("not allowed") {
        return Err(Error::Login(
            "Notiz is not allowed to control Mail. Turn on Mail for Notiz in System Settings > Privacy & Security > Automation."
                .into(),
        ));
    }
    Err(Error::Imap(stderr.trim().to_string()))
}

/// Triggers the macOS Automation prompt and confirms Mail answers.
pub(crate) async fn verify() -> Result<(), Error> {
    run(r#"tell application "Mail" to return (count of accounts)"#.to_string())
        .await
        .map(|_| ())
}

fn list_script(limit: usize) -> String {
    format!(
        r#"set US to character id 31
set RS to character id 30
set nowEpoch to (do shell script "date +%s") as integer
set nowDate to current date
tell application "Mail"
  set total to count of messages of inbox
  if total is 0 then return ""
  set n to {limit}
  if total < n then set n to total
  set ids to (get id of (messages 1 thru n of inbox))
  set subs to (get subject of (messages 1 thru n of inbox))
  set snds to (get sender of (messages 1 thru n of inbox))
  set dts to (get date received of (messages 1 thru n of inbox))
  set rds to (get read status of (messages 1 thru n of inbox))
end tell
set out to ""
repeat with i from 1 to n
  set out to out & (item i of ids) & US & my clean(item i of subs) & US & my clean(item i of snds) & US & (round (nowEpoch + ((item i of dts) - nowDate))) & US & (item i of rds) & RS
end repeat
return out

-- A subject or sender holding the separator characters would split a record.
on clean(t)
  if t is missing value then return ""
  set saved to AppleScript's text item delimiters
  set AppleScript's text item delimiters to {{character id 30, character id 31}}
  set parts to text items of (t as text)
  set AppleScript's text item delimiters to " "
  set t to parts as text
  set AppleScript's text item delimiters to saved
  return t
end clean"#
    )
}

fn read_script(id: u32) -> String {
    format!(
        r#"tell application "Mail"
  set m to first message of inbox whose id is {id}
  return source of m
end tell"#
    )
}

pub(crate) async fn set_seen(id: u32, seen: bool) -> Result<(), Error> {
    run(format!(
        r#"tell application "Mail"
  set m to first message of inbox whose id is {id}
  set read status of m to {seen}
end tell"#
    ))
    .await
    .map(|_| ())
}

// Mail moves a deleted message to the account's Trash, so it stays recoverable.
pub(crate) async fn trash(id: u32) -> Result<(), Error> {
    run(format!(
        r#"tell application "Mail"
  set m to first message of inbox whose id is {id}
  delete m
end tell"#
    ))
    .await
    .map(|_| ())
}

pub(crate) fn parse_sender(raw: &str) -> (String, String) {
    let raw = raw.trim();
    if let (Some(open), Some(close)) = (raw.rfind('<'), raw.rfind('>'))
        && open < close
    {
        let email = raw[open + 1..close].trim().to_string();
        let name = raw[..open].trim().trim_matches('"').trim().to_string();
        return (name, email);
    }
    (String::new(), raw.to_string())
}

pub(crate) fn parse_list(raw: &str) -> Vec<MailMessage> {
    let mut messages: Vec<MailMessage> = raw
        .split(RECORD)
        .filter_map(|record| {
            let mut fields = record.trim_matches(['\n', '\r']).split(FIELD);
            let uid: u32 = fields.next()?.trim().parse().ok()?;
            let subject = fields.next()?.to_string();
            let (from_name, from_email) = parse_sender(fields.next()?);
            // AppleScript prints large integers as reals, e.g. "1.79E+9".
            let epoch: f64 = fields.next()?.trim().parse().ok()?;
            let date = chrono::DateTime::from_timestamp(epoch as i64, 0)
                .map(|d| d.to_rfc3339())
                .unwrap_or_default();
            let seen = fields.next()?.trim() == "true";

            Some(MailMessage {
                uid,
                subject,
                from_name,
                from_email,
                date,
                seen,
            })
        })
        .collect();

    messages.sort_unstable_by(|a, b| b.date.cmp(&a.date));
    messages
}

pub(crate) async fn search(
    addresses: Option<Vec<String>>,
    limit: usize,
) -> Result<Vec<MailMessage>, Error> {
    let limit = limit.clamp(1, MAX_LIMIT);
    let window = if addresses.is_some() {
        SEARCH_WINDOW
    } else {
        limit
    };

    let mut messages = parse_list(&run(list_script(window)).await?);
    if let Some(addresses) = addresses {
        messages.retain(|m| addresses.contains(&m.from_email.to_lowercase()));
    }
    messages.truncate(limit);
    Ok(messages)
}

pub(crate) async fn read_message(uid: u32) -> Result<MailBody, Error> {
    let source = run(read_script(uid)).await?;
    let bytes = source.as_bytes();
    let capped = &bytes[..bytes.len().min(MAX_SOURCE_BYTES)];

    let mut body = crate::client::parse_message(capped);
    body.uid = uid;
    body.truncated |= bytes.len() > MAX_SOURCE_BYTES;
    Ok(body)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_named_and_bare_senders() {
        assert_eq!(
            parse_sender("Fabulove <help@fabulove.co>"),
            ("Fabulove".into(), "help@fabulove.co".into())
        );
        assert_eq!(
            parse_sender("\"Doe, Jane\" <jane@x.com>"),
            ("Doe, Jane".into(), "jane@x.com".into())
        );
        assert_eq!(parse_sender("a@b.com"), (String::new(), "a@b.com".into()));
    }

    #[test]
    fn parses_records_newest_first() {
        let raw = format!(
            "1{f}Old{f}A <a@x.com>{f}1.7E+9{f}true{r}2{f}New{f}B <b@x.com>{f}1.79E+9{f}false{r}",
            f = FIELD,
            r = RECORD
        );
        let list = parse_list(&raw);
        assert_eq!(list.len(), 2);
        assert_eq!(list[0].uid, 2);
        assert!(!list[0].seen);
        assert!(list[1].seen);
    }
}
