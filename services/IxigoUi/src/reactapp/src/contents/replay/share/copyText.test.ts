import { copyText, ICopyEnvironment } from "./copyText";

const field = (value: string) => {
  const input = document.createElement("input");
  input.value = value;
  document.body.appendChild(input);
  return input;
};

const environment = (overrides: Partial<ICopyEnvironment>): ICopyEnvironment & { written: string[]; commands: string[] } => {
  const written: string[] = [];
  const commands: string[] = [];
  return {
    clipboard: { writeText: async (text: string) => void written.push(text) },
    secureContext: true,
    execCommand: (command: string) => {
      commands.push(command);
      return true;
    },
    ...overrides,
    written,
    commands,
  };
};

describe("copying a link", () => {
  it("uses the Clipboard API on a secure page", async () => {
    const env = environment({});
    expect(await copyText("https://x/replay/a.dem", field("https://x/replay/a.dem"), env)).toBe(true);
    expect(env.written).toEqual(["https://x/replay/a.dem"]);
    expect(env.commands).toEqual([]);
  });

  it("uses the older copy command on plain http, on the field selected whole", async () => {
    const env = environment({ secureContext: false });
    const input = field("http://192.168.1.10/replay/a.dem");
    let selected = "";
    env.execCommand = (command) => {
      selected = input.value.substring(input.selectionStart ?? 0, input.selectionEnd ?? 0);
      return command === "copy";
    };
    expect(await copyText(input.value, input, env)).toBe(true);
    expect(selected).toBe("http://192.168.1.10/replay/a.dem");
    expect(env.written).toEqual([]);
  });

  it("falls back to the copy command when the Clipboard API refuses, and without one", async () => {
    const refusing = environment({ clipboard: { writeText: () => Promise.reject(new Error("denied")) } });
    expect(await copyText("a", field("a"), refusing)).toBe(true);
    expect(refusing.commands).toEqual(["copy"]);
    const without = environment({ clipboard: undefined });
    expect(await copyText("a", field("a"), without)).toBe(true);
    expect(without.commands).toEqual(["copy"]);
  });

  it("says so when neither copies, leaving the link selected", async () => {
    const env = environment({ secureContext: false, execCommand: () => false });
    const input = field("http://h/replay/a.dem");
    expect(await copyText(input.value, input, env)).toBe(false);
    expect(document.activeElement).toBe(input);
    const throwing = environment({ secureContext: false, execCommand: () => { throw new Error("no"); } });
    expect(await copyText("a", field("a"), throwing)).toBe(false);
    expect(await copyText("a", null, environment({ secureContext: false }))).toBe(false);
  });
});
