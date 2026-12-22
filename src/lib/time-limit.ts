/** Waits for `work`, but never longer than `ms`. True when it finished in time and didn't fail. */
export async function withinLimit(work: PromiseLike<unknown> | undefined, ms: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<false>((resolve) => (timer = setTimeout(() => resolve(false), ms)));
  const finished = Promise.resolve(work).then(
    () => true,
    () => false,
  );
  try {
    return await Promise.race([finished, limit]);
  } finally {
    clearTimeout(timer);
  }
}
