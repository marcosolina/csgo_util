import { createContext, useContext } from "react";

/**
 * A typed context with its provider and the two ways of reading it. `useStrict` throws outside the provider, naming
 * it, so a component put in the wrong place fails at once instead of reading an empty object; `useOptional` gives
 * null there, for components that also live on pages without the provider.
 *
 * The provider takes the whole value: build it with `useMemo`, or every render of its owner renders every reader.
 */
export const createProvider = <TValue extends object>(name: string) => {
  const Context = createContext<TValue | null>(null);
  Context.displayName = name;

  const useOptional = (): TValue | null => useContext(Context);

  const useStrict = (): TValue => {
    const value = useContext(Context);
    if (value === null) {
      throw new Error(`${name} is read outside its provider`);
    }
    return value;
  };

  return { Provider: Context.Provider, useStrict, useOptional };
};
