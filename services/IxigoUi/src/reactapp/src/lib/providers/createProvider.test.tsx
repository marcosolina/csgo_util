import { render, screen } from "@testing-library/react";
import { createProvider } from "./createProvider";

interface IGreeting {
  text: string;
}
const greeting = createProvider<IGreeting>("Greeting");
const Strict = () => <p>{greeting.useStrict().text}</p>;
const Optional = () => <p>{greeting.useOptional()?.text ?? "nobody"}</p>;

describe("createProvider", () => {
  it("gives the provider's value to both ways of reading it", () => {
    render(
      <greeting.Provider value={{ text: "hello" }}>
        <Strict />
        <Optional />
      </greeting.Provider>
    );
    expect(screen.getAllByText("hello")).toHaveLength(2);
  });

  it("fails by name outside the provider when the value is needed", () => {
    // React prints the error it is about to throw
    const printed = jest.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => render(<Strict />)).toThrow("Greeting is read outside its provider");
    printed.mockRestore();
  });

  it("gives null outside the provider when the value is optional", () => {
    render(<Optional />);
    expect(screen.getByText("nobody")).toBeInTheDocument();
  });
});
