/** One of the bot's answers, as its query has it */
export interface IBotAnswer {
  isFetching: boolean;
  isError: boolean;
  /** The list it is asked for; undefined when it is not in the answer */
  list: unknown[] | undefined;
}

/** All it was asked is there; something is missing and may still come; something is missing and will not */
export type BotState = "answered" | "asked" | "silent";

/**
 * Whether the page can be shown, which is made of all of the bot's answers. An answer can be missing in two ways: an
 * error, and an empty "OK", which the gateway gives for a service that is not running. An empty list is an answer, and
 * what is only asked again, as the settings are when one was saved, is not missing meanwhile.
 */
export const botStateOf = (answers: IBotAnswer[]): BotState => {
  if (!answers.some((answer) => answer.isError || !answer.list)) {
    return "answered";
  }
  return answers.some((answer) => answer.isFetching) ? "asked" : "silent";
};
