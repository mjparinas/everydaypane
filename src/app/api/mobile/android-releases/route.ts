import { parseAndroidReleases } from "@/lib/androidReleases";

// Only public release metadata goes through here. A shared cache keeps individual phones off GitHub's API quota.
export async function GET() {
  try {
    const response = await fetch("https://api.github.com/repos/mjparinas/everydaypane/releases?per_page=30", {
      headers: { Accept: "application/vnd.github+json" },
      next: { revalidate: 300 },
      signal: AbortSignal.timeout(8_000),
    });
    if (!response.ok) throw new Error("GitHub releases unavailable");
    return Response.json(
      { releases: parseAndroidReleases(await response.json()) },
      {
        headers: { "Cache-Control": "public, max-age=60, s-maxage=300" },
      },
    );
  } catch {
    return Response.json({ error: "Android releases unavailable" }, { status: 503 });
  }
}
