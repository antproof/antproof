import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckView, type CheckPayload } from "@/components/check-view";
import { getCheck } from "@/lib/checks";
import { plain } from "@/lib/http";
import { uuidInput } from "@/lib/inputs";
import { label } from "@/lib/queries";

type Props = { params: Promise<{ id: string }> };
const load = async ({ params }: Props) => {
  const id = uuidInput.safeParse((await params).id);
  const check = id.success ? await getCheck(id.data).catch(() => null) : null;
  return check ?? notFound();
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const check = await load(props);
  return { title: `${label(check)} rule check`, description: `Every rule asked of ${label(check)} on Robinhood Chain, with the evidence behind each answer.` };
}

export default async function CheckPage(props: Props) {
  return <CheckView initial={plain(await load(props)) as CheckPayload} />;
}
