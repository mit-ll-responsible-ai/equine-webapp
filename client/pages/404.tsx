import DocumentTitle from "@/components/DocumentTitle"

export default function NotFoundPage() {
  return (
    <div className="p-3">
      <DocumentTitle title="Page Not Found"/>
      <h1>There is no page at this address</h1>
      <p>Look for a typing mistake in the address, or choose a page in the navigation above.</p>
    </div>
  )
}
