// Ask again and again, but less often the longer a page is left open. Coming back to the
// page starts afresh. Free hosting is shared by everyone who wants to try this.
export function keepAsking(ask, gap) {
  let since = Date.now();
  let timer;
  const next = () => {
    const minutes = (Date.now() - since) / 60_000;
    timer = setTimeout(async () => {
      if (!document.hidden) await Promise.resolve(ask()).catch(() => {});
      next();
    }, minutes < 3 ? gap : minutes < 15 ? gap * 4 : gap * 15);
  };
  const back = () => {
    if (document.hidden) return;
    since = Date.now();
    clearTimeout(timer);
    Promise.resolve(ask()).catch(() => {});
    next();
  };
  document.addEventListener("visibilitychange", back);
  next();
  return () => { clearTimeout(timer); document.removeEventListener("visibilitychange", back); };
}
