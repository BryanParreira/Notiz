import { Trans, useLingui } from "@lingui/react/macro";
import { PlusIcon, Trash2Icon } from "lucide-react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@notiz/ui/components/ui/select";
import { Switch } from "@notiz/ui/components/ui/switch";

import {
  type Action,
  isRuleComplete,
  type Rule,
  type Trigger,
  useAutomations,
} from "./rules";

import { useFolders } from "~/folders/hooks";
import { id } from "~/shared/utils";

const FIELD =
  "border-input bg-card h-8 rounded-md border px-2 text-sm outline-hidden focus:border-primary/50";

/** Settings section for local "when, then" rules about notes. */
export function AutomationsSettings() {
  const rules = useAutomations((state) => state.rules);
  const addRule = useAutomations((state) => state.addRule);

  return (
    <div>
      <h2 className="mb-1 font-sans text-lg font-semibold">
        <Trans>Automations</Trans>
      </h2>
      <p className="text-muted-foreground mb-4 text-xs">
        <Trans>
          Simple rules that tidy notes for you. They run on this Mac only, when
          you change a note.
        </Trans>
      </p>
      <div className="flex flex-col gap-3">
        {rules.map((rule) => (
          <RuleRow key={rule.id} rule={rule} />
        ))}
        <button
          type="button"
          onClick={() =>
            addRule({
              id: id(),
              enabled: true,
              trigger: { kind: "tag_added", tag: "" },
              action: { kind: "move_to_folder", folder: "" },
            })
          }
          className="text-muted-foreground hover:text-foreground flex w-fit items-center gap-1.5 text-sm transition-colors"
        >
          <PlusIcon size={14} />
          <Trans>Add a rule</Trans>
        </button>
      </div>
    </div>
  );
}

function RuleRow({ rule }: { rule: Rule }) {
  const { t } = useLingui();
  const updateRule = useAutomations((state) => state.updateRule);
  const removeRule = useAutomations((state) => state.removeRule);
  const folders = useFolders();
  const complete = isRuleComplete(rule);

  const setTrigger = (trigger: Trigger) => updateRule(rule.id, { trigger });
  const setAction = (action: Action) => updateRule(rule.id, { action });

  return (
    <div className="border-border flex flex-col gap-2 rounded-xl border p-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground w-12">
          <Trans>When</Trans>
        </span>
        <Select
          value={rule.trigger.kind}
          onValueChange={(kind) =>
            setTrigger(
              kind === "tag_added"
                ? { kind, tag: "" }
                : kind === "title_contains"
                  ? { kind, text: "" }
                  : { kind: "all_tasks_done" },
            )
          }
        >
          <SelectTrigger
            aria-label={t`Trigger`}
            className="bg-card h-8 w-56 shadow-none focus:ring-0"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="tag_added">{t`a note gets the tag`}</SelectItem>
            <SelectItem value="title_contains">
              {t`a note's title contains`}
            </SelectItem>
            <SelectItem value="all_tasks_done">
              {t`every task in a note is done`}
            </SelectItem>
          </SelectContent>
        </Select>
        {rule.trigger.kind === "tag_added" && (
          <input
            aria-label={t`Tag`}
            placeholder="#tag"
            value={rule.trigger.tag}
            onChange={(event) =>
              setTrigger({
                kind: "tag_added",
                tag: event.target.value.replace(/^#/, ""),
              })
            }
            className={`${FIELD} w-36`}
          />
        )}
        {rule.trigger.kind === "title_contains" && (
          <input
            aria-label={t`Title text`}
            placeholder={t`e.g. Invoice`}
            value={rule.trigger.text}
            onChange={(event) =>
              setTrigger({ kind: "title_contains", text: event.target.value })
            }
            className={`${FIELD} w-36`}
          />
        )}
        <div className="ml-auto flex items-center gap-2">
          <Switch
            aria-label={t`Rule is on`}
            checked={rule.enabled}
            onCheckedChange={(enabled) => updateRule(rule.id, { enabled })}
          />
          <button
            type="button"
            aria-label={t`Delete rule`}
            onClick={() => removeRule(rule.id)}
            className="text-muted-foreground hover:text-destructive rounded p-1 transition-colors"
          >
            <Trash2Icon size={14} />
          </button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground w-12">
          <Trans>Then</Trans>
        </span>
        <Select
          value={rule.action.kind}
          onValueChange={(kind) =>
            setAction(
              kind === "add_tag"
                ? { kind: "add_tag", tag: "" }
                : { kind: "move_to_folder", folder: "" },
            )
          }
        >
          <SelectTrigger
            aria-label={t`Action`}
            className="bg-card h-8 w-56 shadow-none focus:ring-0"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="move_to_folder">{t`move it to folder`}</SelectItem>
            <SelectItem value="add_tag">{t`add the tag`}</SelectItem>
          </SelectContent>
        </Select>
        {rule.action.kind === "move_to_folder" ? (
          <Select
            value={rule.action.folder || undefined}
            onValueChange={(folder) =>
              setAction({ kind: "move_to_folder", folder })
            }
          >
            <SelectTrigger
              aria-label={t`Folder`}
              className="bg-card h-8 w-48 shadow-none focus:ring-0"
            >
              <SelectValue placeholder={t`Choose a folder`} />
            </SelectTrigger>
            <SelectContent>
              {folders.length === 0 ? (
                <div className="text-muted-foreground px-2 py-1.5 text-xs">
                  <Trans>Make a folder in Notes first.</Trans>
                </div>
              ) : (
                folders.map((folder) => (
                  <SelectItem key={folder.id} value={folder.id}>
                    {folder.id}
                  </SelectItem>
                ))
              )}
            </SelectContent>
          </Select>
        ) : (
          <input
            aria-label={t`Tag to add`}
            placeholder="#tag"
            value={rule.action.tag}
            onChange={(event) =>
              setAction({
                kind: "add_tag",
                tag: event.target.value.replace(/^#/, ""),
              })
            }
            className={`${FIELD} w-36`}
          />
        )}
        {!complete && (
          <span className="text-muted-foreground text-xs">
            <Trans>Fill in both parts to turn this on.</Trans>
          </span>
        )}
      </div>
    </div>
  );
}
