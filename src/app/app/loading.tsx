export default function AppLoading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Đang tải trang">
      <div className="space-y-2">
        <div className="t-skeleton h-7 w-48 rounded-lg" />
        <div className="t-skeleton h-4 w-64 rounded-md" />
      </div>
      <div className="t-skeleton h-40 w-full rounded-[1.1rem]" />
      <div className="grid grid-cols-2 gap-3">
        <div className="t-skeleton h-20 rounded-xl" />
        <div className="t-skeleton h-20 rounded-xl" />
      </div>
      <div className="t-skeleton h-28 w-full rounded-[1.1rem]" />
    </div>
  );
}
