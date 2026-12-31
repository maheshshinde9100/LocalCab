import Cab from "../cab";
import { notFound } from "next/navigation";
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string[] }>;
}) {
  const { slug } = await params;
  if (
    ![
      "driver",
      "track",
      "trip",
      "dispute",
      "rides",
      "account",
      "help",
      "about",
      "safety",
    ].includes(slug[0]) ||
    slug.length !==
      (["driver", "rides", "account", "help", "about", "safety"].includes(
        slug[0],
      )
        ? 1
        : 2)
  )
    notFound();
  return <Cab page={slug[0]} id={slug[1]} />;
}
