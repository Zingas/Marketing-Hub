import { redirect } from "next/navigation";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** The videos page used to live at /social. Keep old links and bookmarks working. */
export default async function SocialRedirect({ searchParams }: Props) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    for (const v of Array.isArray(value) ? value : value ? [value] : []) params.append(key, v);
  }
  const q = params.toString();
  redirect(`/videos${q ? `?${q}` : ""}`);
}
