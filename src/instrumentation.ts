export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const load = new Function("specifier", "return import(specifier)") as (specifier: string) => Promise<unknown>;
  const href = `file://${process.cwd()}/src/sync-boot.mjs`;
  try {
    await load(href);
  } catch (error) {
    console.error("Sync timer did not start.", error instanceof Error ? error.message : "unknown error");
  }
}
