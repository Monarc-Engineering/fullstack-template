import Loader from '@/components/common/loader'

// Shown in the dashboard layout while a page's server work finishes, so
// navigating between dashboard pages responds at once (as in Gigz).
export default function DashboardLoading() {
  return (
    <div className="flex flex-1 items-center justify-center p-8">
      <Loader label="Loading page" />
    </div>
  )
}
