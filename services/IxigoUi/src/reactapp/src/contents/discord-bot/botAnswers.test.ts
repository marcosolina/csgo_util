import { botStateOf, IBotAnswer } from "./botAnswers";

const answer = (change: Partial<IBotAnswer> = {}): IBotAnswer => ({ isFetching: false, isError: false, list: ["something"], ...change });

describe("botStateOf", () => {
  it("has answered with everything, an empty list included", () => {
    expect(botStateOf([answer(), answer(), answer()])).toBe("answered");
    expect(botStateOf([answer(), answer({ list: [] })])).toBe("answered");
  });

  it("is silent when an answer is an error, or has nothing in it", () => {
    expect(botStateOf([answer(), answer({ isError: true, list: undefined })])).toBe("silent");
    expect(botStateOf([answer({ list: undefined }), answer()])).toBe("silent");
  });

  it("is still being asked while an answer is missing and any may come", () => {
    expect(botStateOf([answer({ isFetching: true, list: undefined }), answer({ isError: true })])).toBe("asked");
    expect(botStateOf([answer({ isFetching: true, list: undefined }), answer()])).toBe("asked");
    expect(botStateOf([answer({ list: undefined }), answer({ isFetching: true })])).toBe("asked");
  });

  it("has answered while what is there is only asked again", () => {
    expect(botStateOf([answer({ isFetching: true }), answer()])).toBe("answered");
  });
});
