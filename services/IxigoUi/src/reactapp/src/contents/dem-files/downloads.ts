import { useCallback, useMemo, useState } from "react";
import { SERVICES_URLS } from "../../lib/constants/paths";
import { createProvider } from "../../lib/providers";

interface IDownloads {
  /** The demos being downloaded, by file name */
  running: ReadonlySet<string>;
  download: (fileName: string) => void;
}

const downloads = createProvider<IDownloads>("Downloads");
export const DownloadsProvider = downloads.Provider;
export const useDownloads = downloads.useStrict;

/** Fetches a demo and hands it to the browser to save */
const saveDemo = async (fileName: string) => {
  const url = `${SERVICES_URLS["dem-manager"]["get-dem-file"]}/${fileName}`;
  const resp = await fetch(url, { method: "get", mode: "no-cors", referrerPolicy: "no-referrer" });
  if (!resp.ok) return;
  const blob = await resp.blob();
  const aElement = document.createElement("a");
  aElement.setAttribute("download", fileName);
  const href = URL.createObjectURL(blob);
  aElement.href = href;
  aElement.setAttribute("target", "_blank");
  aElement.click();
  URL.revokeObjectURL(href);
};

/**
 * The Dem files page's running downloads. The page holds them, not the rows: a night's rows go when it closes
 * (IX-104), and its button must still turn when the night is opened again, or the same 40 to 75 MB start twice.
 */
export const useDownloadsValue = (): IDownloads => {
  const [running, setRunning] = useState<ReadonlySet<string>>(new Set());
  const download = useCallback(async (fileName: string) => {
    setRunning((now) => new Set(now).add(fileName));
    try {
      await saveDemo(fileName);
    } catch {
      // The connection dropped: the button can be pressed again
    } finally {
      setRunning((now) => new Set(Array.from(now).filter((name) => name !== fileName)));
    }
  }, []);
  return useMemo(() => ({ running, download }), [running, download]);
};
