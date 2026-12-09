
export const metadata = {
  title: "Data Deletion | Gift Vibes",
  description: "Instructions for requesting deletion of personal data from Gift Vibes.",
};

export default function DataDeletionPage() {
  return (
    <main className="min-h-screen bg-gray-50 px-5 py-12 text-gray-800">
      <article className="mx-auto max-w-3xl rounded-2xl bg-white p-6 shadow-sm sm:p-10">
        <h1 className="mb-3 text-3xl font-bold">
          Data Deletion Instructions
        </h1>

        <p className="mb-8 text-sm text-gray-500">
          Gift Vibes
        </p>

        <section className="space-y-6 leading-7">
          <div>
            <h2 className="mb-2 text-xl font-semibold">
              1. Your Privacy
            </h2>
            <p>
              Gift Vibes respects your privacy. You may request
              deletion of personal information that we hold about you.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-xl font-semibold">
              2. How to Request Data Deletion
            </h2>
            <ol className="list-decimal space-y-2 pl-6">
              <li>Contact Gift Vibes through our official Facebook Page.</li>
              <li>Write that you want to request deletion of your personal data.</li>
              <li>Provide your name and registered phone number so we can identify your customer record.</li>
              <li>We may contact you to verify your request.</li>
            </ol>
          </div>

          <div>
            <h2 className="mb-2 text-xl font-semibold">
              3. What Information Can Be Deleted?
            </h2>
            <p>
              Depending on applicable legal requirements, we may
              delete customer names, phone numbers, delivery
              addresses, and related order information.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-xl font-semibold">
              4. Processing of Requests
            </h2>
            <p>
              We will review your request and inform you of the
              outcome. Certain information may need to be retained
              where required by law or for legitimate business records.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-xl font-semibold">
              5. Contact
            </h2>
            <p>
              For data deletion requests, please contact Gift Vibes
              through our official Facebook Page.
            </p>
          </div>
        </section>

        <footer className="mt-10 border-t pt-5 text-center text-sm text-gray-500">
          © {new Date().getFullYear()} Gift Vibes. All rights reserved.
        </footer>
      </article>
    </main>
  );
}
