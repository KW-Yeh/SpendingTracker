import EditRecordContainer from '@/composites/EditRecordContainer';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const { id, from } = await searchParams;
  return <EditRecordContainer recordId={id} fromWidget={from === 'widget'} />;
}
