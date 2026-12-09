use std::path::{Path, PathBuf};

use tauri_plugin_settings::SettingsPluginExt;

pub struct Fs2<'a, R: tauri::Runtime, M: tauri::Manager<R>> {
    manager: &'a M,
    _runtime: std::marker::PhantomData<fn() -> R>,
}

impl<'a, R: tauri::Runtime, M: tauri::Manager<R>> Fs2<'a, R, M> {
    fn base(&self) -> Result<PathBuf, crate::Error> {
        self.manager
            .settings()
            .vault_base()
            .map(|p| p.into_std_path_buf())
            .map_err(|e| crate::Error::Path(e.to_string()))
    }

    fn validate_path(&self, path: &Path) -> Result<PathBuf, crate::Error> {
        let base = self.base()?;
        Self::validate_path_in(&base, path)
    }

    fn validate_path_in(base: &Path, path: &Path) -> Result<PathBuf, crate::Error> {
        // `..` in a path whose parent does not exist yet would pass the
        // component-wise prefix check below without being resolved.
        if path
            .components()
            .any(|c| matches!(c, std::path::Component::ParentDir))
        {
            return Err(crate::Error::PathForbidden(path.to_path_buf()));
        }

        let base = base.to_path_buf();

        let resolved = if path.is_absolute() {
            path.to_path_buf()
        } else {
            base.join(path)
        };

        let canonical_base = base.canonicalize().unwrap_or_else(|_| base.clone());

        let canonical_path =
            if resolved.exists() {
                resolved.canonicalize()?
            } else {
                let parent = resolved.parent().ok_or_else(|| {
                    crate::Error::Path("invalid path: no parent directory".to_string())
                })?;

                if parent.exists() {
                    let canonical_parent = parent.canonicalize()?;
                    canonical_parent.join(resolved.file_name().ok_or_else(|| {
                        crate::Error::Path("invalid path: no file name".to_string())
                    })?)
                } else {
                    resolved.clone()
                }
            };

        if canonical_path.starts_with(&canonical_base) {
            Ok(resolved)
        } else {
            Err(crate::Error::PathForbidden(resolved))
        }
    }

    /// Writes inside the notes folder or the Downloads folder (where exports go),
    /// and nowhere else.
    pub fn write_text_file(&self, path: &Path, content: &str) -> Result<(), crate::Error> {
        if !path.is_absolute() {
            return Err(crate::Error::PathForbidden(path.to_path_buf()));
        }

        let mut allowed = Vec::new();
        if let Ok(base) = self.base() {
            allowed.push(base);
        }
        if let Ok(downloads) = tauri::Manager::path(self.manager.app_handle()).download_dir() {
            allowed.push(downloads);
        }

        let validated = allowed
            .iter()
            .find_map(|base| Self::validate_path_in(base, path).ok())
            .ok_or_else(|| crate::Error::PathForbidden(path.to_path_buf()))?;

        if let Some(parent) = validated.parent() {
            std::fs::create_dir_all(parent)?;
        }
        atomic_write(&validated, content.as_bytes())?;
        Ok(())
    }

    pub fn read_text_file(&self, path: &Path) -> Result<String, crate::Error> {
        let validated_path = self.validate_path(path)?;
        let content = std::fs::read_to_string(&validated_path)?;
        Ok(content)
    }

    pub fn remove(&self, path: &Path) -> Result<(), crate::Error> {
        let validated_path = self.validate_path(path)?;

        if !validated_path.exists() {
            return Ok(());
        }

        let metadata = std::fs::symlink_metadata(&validated_path)?;

        if metadata.is_dir() {
            std::fs::remove_dir_all(&validated_path)?;
        } else {
            std::fs::remove_file(&validated_path)?;
        }

        Ok(())
    }
}

pub trait Fs2PluginExt<R: tauri::Runtime> {
    fn fs2(&self) -> Fs2<'_, R, Self>
    where
        Self: tauri::Manager<R> + Sized;
}

impl<R: tauri::Runtime, T: tauri::Manager<R>> Fs2PluginExt<R> for T {
    fn fs2(&self) -> Fs2<'_, R, Self>
    where
        Self: Sized,
    {
        Fs2 {
            manager: self,
            _runtime: std::marker::PhantomData,
        }
    }
}

fn atomic_write(path: &Path, contents: &[u8]) -> std::io::Result<()> {
    use std::io::Write;

    let parent = path.parent().unwrap_or_else(|| Path::new("."));
    let tmp = parent.join(format!(".tmp-notiz-fs2-{}", std::process::id()));
    let result = (|| {
        let mut file = std::fs::File::create(&tmp)?;
        file.write_all(contents)?;
        file.sync_all()?;
        drop(file);
        std::fs::rename(&tmp, path)
    })();
    if result.is_err() {
        let _ = std::fs::remove_file(&tmp);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_parent_dir_components() {
        let base = std::env::temp_dir();
        let path = base.join("missing").join("..").join("..").join("etc").join("x");
        assert!(matches!(
            Fs2::<tauri::Wry, tauri::AppHandle<tauri::Wry>>::validate_path_in(&base, &path),
            Err(crate::Error::PathForbidden(_))
        ));
    }

    #[test]
    fn rejects_paths_outside_base() {
        let base = std::env::temp_dir().join("notiz-fs2-base");
        std::fs::create_dir_all(&base).unwrap();
        assert!(Fs2::<tauri::Wry, tauri::AppHandle<tauri::Wry>>::validate_path_in(&base, Path::new("/etc/hosts")).is_err());
        assert!(Fs2::<tauri::Wry, tauri::AppHandle<tauri::Wry>>::validate_path_in(&base, &base.join("note.md")).is_ok());
    }
}
