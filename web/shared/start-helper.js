// A page is still useful without its helper, and a connection that drops for a moment should
// not cost anyone theirs. A browser remembers a failed file, so each new try has a new address.
export async function startHelper(load) {
  for (let i = 0; i < 4; i += 1) {
    try { return await load(i ? `?again=${i}` : ""); } catch (error) {
      console.warn("The helper did not load", error.message);
      await new Promise((done) => { setTimeout(done, 1500 * 2 ** i); });
    }
  }
  const sorry = Object.assign(document.createElement("p"), { className: "hint", textContent: "The helper did not load. Everything else on this page works without it. Reload to try again." });
  document.getElementById("agent-app").prepend(sorry);
  document.getElementById("starts").hidden = true;
  return null;
}
