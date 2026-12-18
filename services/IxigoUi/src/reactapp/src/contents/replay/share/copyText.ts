/** What copying needs from the browser; the real ones by default, stand-ins in tests */
export interface ICopyEnvironment {
  clipboard: Pick<Clipboard, "writeText"> | undefined;
  secureContext: boolean;
  execCommand: (command: string) => boolean;
}

const browserEnvironment = (): ICopyEnvironment => ({
  clipboard: navigator.clipboard,
  secureContext: window.isSecureContext,
  // The older copy command: deprecated, and the only one on a page served over plain http
  execCommand: (command) => document.execCommand(command),
});

/**
 * Copies a link (IX-048): through the Clipboard API where the browser has it (https and localhost), else, or when
 * it refuses, with the older copy command on the field that shows the link, selected first (a field of the dialog
 * itself: one outside it would lose the focus to the dialog). True when the link was copied; when not, the field is
 * left selected, to copy by hand.
 */
export const copyText = async (text: string, field: HTMLInputElement | null, environment: ICopyEnvironment = browserEnvironment()): Promise<boolean> => {
  if (environment.clipboard && environment.secureContext) {
    try {
      await environment.clipboard.writeText(text);
      return true;
    } catch {
      // Refused (no permission, the page not focused): the older way below
    }
  }
  if (!field) return false;
  field.focus();
  field.select();
  field.setSelectionRange(0, field.value.length);
  try {
    return environment.execCommand("copy");
  } catch {
    return false;
  }
};

/** Whether the browser offers its own share panel (navigator.share: phones, and only on https or localhost) */
export const canShare = (): boolean => typeof navigator !== "undefined" && typeof navigator.share === "function";
