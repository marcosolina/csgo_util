/** Work done so many pieces at a time, begun in the order it was given */
export const inTurn = (atOnce: number) => {
  const waiting: (() => void)[] = [];
  let busy = 0;
  const next = () => {
    if (busy >= atOnce) return;
    const begin = waiting.shift();
    if (!begin) return;
    busy++;
    begin();
  };
  return <T>(work: () => Promise<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      waiting.push(() => {
        work()
          .then(resolve, reject)
          .finally(() => {
            busy--;
            next();
          });
      });
      next();
    });
};
