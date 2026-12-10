import { Trans } from "@lingui/react/macro";
import { useForm } from "@tanstack/react-form";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { getVersion } from "@tauri-apps/api/app";
import { disable, enable } from "@tauri-apps/plugin-autostart";

import { commands as trayCommands } from "@notiz/plugin-tray";
import { commands as windowsCommands } from "@notiz/plugin-windows";
import type { General, GeneralStorage } from "@notiz/store";

import { AppSettingsView } from "./app-settings";
import { SettingRow } from "./app-settings";
import {
  CORE_TRANSCRIPTION_LANGUAGE_CODES,
  getAdditionalSpokenLanguages,
} from "./language";
import { MainLanguageView } from "./main-language";
import { NotificationSettingsView } from "./notification";
import { Permissions } from "./permissions";
import { SpokenLanguagesView } from "./spoken-languages";
import { StorageSettingsView } from "./storage";
import { ThemeSelector } from "./theme";
import { TimezoneSelector } from "./timezone";
import { WeekStartSelector } from "./week-start";

import { AutomationsSettings } from "~/automations/settings";
import { useDesktopUpdateControl } from "~/main/update-banner";
import { Data } from "~/settings/data";
import { SettingsPageTitle } from "~/settings/page-title";
import { useConfigValue, useConfigValues } from "~/shared/config";
import * as settings from "~/store/tinybase/store/settings";

type GeneralFormValues = Omit<General, "personalization_dictionary_terms">;

function useSettingsForm() {
  const settingsValue = useConfigValues([
    "autostart",
    "auto_start_scheduled_meetings",
    "auto_stop_meetings",
    "floating_bar_enabled",
    "live_caption_enabled",
    "show_app_in_dock",
    "show_tray_icon",
    "notification_detect",
    "ai_language",
    "spoken_languages",
    "current_stt_provider",
  ] as const);

  const setPartialValues = settings.UI.useSetPartialValuesCallback(
    (row: Partial<GeneralFormValues>) =>
      ({
        ...row,
        spoken_languages: row.spoken_languages
          ? JSON.stringify(row.spoken_languages)
          : undefined,
        ignored_platforms: row.ignored_platforms
          ? JSON.stringify(row.ignored_platforms)
          : undefined,
        included_platforms: row.included_platforms
          ? JSON.stringify(row.included_platforms)
          : undefined,
        ignored_recurring_series: row.ignored_recurring_series
          ? JSON.stringify(row.ignored_recurring_series)
          : undefined,
        ignored_events: row.ignored_events
          ? JSON.stringify(row.ignored_events)
          : undefined,
      }) satisfies Partial<GeneralStorage>,
    [],
    settings.STORE_ID,
  );

  const form = useForm({
    defaultValues: {
      autostart: settingsValue.autostart,
      auto_start_scheduled_meetings:
        settingsValue.auto_start_scheduled_meetings,
      auto_stop_meetings: settingsValue.auto_stop_meetings,
      floating_bar_enabled: settingsValue.floating_bar_enabled,
      live_caption_enabled: settingsValue.live_caption_enabled,
      show_app_in_dock: settingsValue.show_app_in_dock,
      show_tray_icon: settingsValue.show_tray_icon,
      notification_detect: settingsValue.notification_detect,
      ai_language: settingsValue.ai_language,
      spoken_languages: getAdditionalSpokenLanguages(
        settingsValue.ai_language,
        settingsValue.spoken_languages,
      ),
    },
    listeners: {
      onChange: ({ formApi }) => {
        const {
          form: { errors },
        } = formApi.getAllErrors();
        if (errors.length > 0) {
          console.log(errors);
        }
        void formApi.handleSubmit();
      },
    },
    onSubmit: ({ value }) => {
      const previousShowAppInDock = settingsValue.show_app_in_dock;
      const previousShowTrayIcon = settingsValue.show_tray_icon;
      const normalizedValue = {
        ...value,
        spoken_languages: getAdditionalSpokenLanguages(
          value.ai_language,
          value.spoken_languages,
        ),
      };

      setPartialValues(normalizedValue);

      if (normalizedValue.autostart) {
        void enable();
      } else {
        void disable();
      }

      if (normalizedValue.show_app_in_dock !== previousShowAppInDock) {
        void windowsCommands
          .setShowAppInDock(normalizedValue.show_app_in_dock)
          .then((result) => {
            if (result.status === "error") {
              console.error(result.error);
            }
          })
          .catch(console.error);
      }

      if (normalizedValue.show_tray_icon !== previousShowTrayIcon) {
        void trayCommands
          .setTrayIconVisible(normalizedValue.show_tray_icon)
          .then((result) => {
            if (result.status === "error") {
              console.error(result.error);
            }
          })
          .catch(console.error);
      }
    },
  });

  return { form, value: settingsValue };
}

export function SettingsApp() {
  const { form } = useSettingsForm();

  return (
    <div className="flex flex-col gap-8">
      <SettingsPageTitle title={<Trans>App</Trans>} />
      <div className="flex flex-col gap-4">
        <ThemeSelector />
        <form.Field name="autostart">
          {(autostartField) => (
            <form.Field name="auto_start_scheduled_meetings">
              {(autoStartScheduledMeetingsField) => (
                <form.Field name="auto_stop_meetings">
                  {(autoStopMeetingsField) => (
                    <form.Field name="floating_bar_enabled">
                      {(floatingBarEnabledField) => (
                        <form.Field name="live_caption_enabled">
                          {(liveCaptionEnabledField) => (
                            <form.Field name="show_app_in_dock">
                              {(showAppInDockField) => (
                                <form.Field name="show_tray_icon">
                                  {(showTrayIconField) => (
                                    <AppSettingsView
                                      autostart={{
                                        value: autostartField.state.value,
                                        onChange: (val) =>
                                          autostartField.handleChange(val),
                                      }}
                                      autoStartScheduledMeetings={{
                                        value:
                                          autoStartScheduledMeetingsField.state
                                            .value,
                                        onChange: (val) =>
                                          autoStartScheduledMeetingsField.handleChange(
                                            val,
                                          ),
                                      }}
                                      autoStopMeetings={{
                                        value:
                                          autoStopMeetingsField.state.value,
                                        onChange: (val) =>
                                          autoStopMeetingsField.handleChange(
                                            val,
                                          ),
                                      }}
                                      floatingBar={{
                                        value:
                                          floatingBarEnabledField.state.value,
                                        onChange: (val) =>
                                          floatingBarEnabledField.handleChange(
                                            val,
                                          ),
                                      }}
                                      liveCaption={{
                                        value:
                                          liveCaptionEnabledField.state.value,
                                        onChange: (val) =>
                                          liveCaptionEnabledField.handleChange(
                                            val,
                                          ),
                                      }}
                                      showAppInDock={{
                                        value: showAppInDockField.state.value,
                                        onChange: (val) =>
                                          showAppInDockField.handleChange(val),
                                      }}
                                      showTrayIcon={{
                                        value: showTrayIconField.state.value,
                                        onChange: (val) =>
                                          showTrayIconField.handleChange(val),
                                      }}
                                    />
                                  )}
                                </form.Field>
                              )}
                            </form.Field>
                          )}
                        </form.Field>
                      )}
                    </form.Field>
                  )}
                </form.Field>
              )}
            </form.Field>
          )}
        </form.Field>
      </div>

      <div>
        <h2 className="mb-4 font-sans text-lg font-semibold">
          <Trans>Language &amp; Region</Trans>
        </h2>
        <div className="flex flex-col gap-6">
          <form.Field name="ai_language">
            {(field) => (
              <MainLanguageView
                value={field.state.value}
                onChange={(val) => {
                  field.handleChange(val);
                  form.setFieldValue(
                    "spoken_languages",
                    getAdditionalSpokenLanguages(
                      val,
                      form.state.values.spoken_languages,
                    ),
                  );
                }}
                supportedLanguages={CORE_TRANSCRIPTION_LANGUAGE_CODES}
              />
            )}
          </form.Field>
          <TimezoneSelector />
          <WeekStartSelector />
          <form.Field name="spoken_languages">
            {(field) => (
              <SpokenLanguagesView
                mainLanguage={form.state.values.ai_language}
                value={field.state.value}
                onChange={(val) =>
                  field.handleChange(
                    getAdditionalSpokenLanguages(
                      form.state.values.ai_language,
                      val,
                    ),
                  )
                }
                supportedLanguages={CORE_TRANSCRIPTION_LANGUAGE_CODES}
              />
            )}
          </form.Field>
          <UpdatesSettings />
          <ReplayWelcomeTour />
        </div>
      </div>

      <AutomationsSettings />
    </div>
  );
}

function UpdatesSettings() {
  const autoUpdate = useConfigValue("auto_update");
  const setAutoUpdate = settings.UI.useSetValueCallback(
    "auto_update",
    (value: boolean) => value,
    [],
    settings.STORE_ID,
  );
  const update = useDesktopUpdateControl();
  const { data: version } = useQuery({
    queryKey: ["app-version"],
    queryFn: () => getVersion(),
  });

  return (
    <div className="flex flex-col gap-4">
      <SettingRow
        title={<Trans>Update automatically</Trans>}
        description={
          <Trans>
            Check for new versions and download them in the background.
          </Trans>
        }
        checked={autoUpdate}
        onChange={setAutoUpdate}
      />
      <div className="flex items-center justify-between gap-4">
        <p className="text-muted-foreground text-xs">
          {update.status === "ready" ? (
            <Trans>Version {update.version} is ready to install.</Trans>
          ) : update.status === "available" ? (
            <Trans>Version {update.version} is available.</Trans>
          ) : (
            <Trans>Notiz {version ?? ""} is up to date.</Trans>
          )}
        </p>
        <button
          type="button"
          disabled={update.checking}
          onClick={() =>
            update.status === "ready"
              ? update.installUpdate()
              : update.status === "available"
                ? update.downloadUpdate()
                : void update.checkForUpdates()
          }
          className="border-border hover:bg-muted rounded-full border px-3 py-1.5 text-sm transition-colors disabled:opacity-60"
        >
          {update.status === "ready" ? (
            <Trans>Restart to update</Trans>
          ) : update.status === "available" ? (
            <Trans>Download</Trans>
          ) : update.checking ? (
            <Trans>Checking…</Trans>
          ) : (
            <Trans>Check for updates</Trans>
          )}
        </button>
      </div>
    </div>
  );
}

function ReplayWelcomeTour() {
  const navigate = useNavigate();
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex-1">
        <h3 className="mb-1 text-sm font-medium">
          <Trans>Welcome tour</Trans>
        </h3>
        <p className="text-muted-foreground text-xs">
          <Trans>Run the first-time setup again.</Trans>
        </p>
      </div>
      <button
        type="button"
        onClick={() => void navigate({ to: "/app/onboarding" })}
        className="border-border hover:bg-muted rounded-full border px-3 py-1.5 text-sm transition-colors"
      >
        <Trans>Replay</Trans>
      </button>
    </div>
  );
}

export function SettingsData() {
  return (
    <div className="flex flex-col gap-8">
      <SettingsPageTitle title={<Trans>Data</Trans>} />
      <StorageSettingsView />
      <Data />
    </div>
  );
}

export function SettingsNotifications() {
  return (
    <div className="flex flex-col gap-6">
      <SettingsPageTitle title={<Trans>Notifications</Trans>} />
      <NotificationSettingsView />
    </div>
  );
}

export function SettingsPermissions() {
  return (
    <div className="flex flex-col gap-8">
      <SettingsPageTitle title={<Trans>Permissions</Trans>} />
      <Permissions />
    </div>
  );
}
