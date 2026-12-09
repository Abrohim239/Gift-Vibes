
export const metadata = {
  title: "Privacy Policy | Gift Vibes",
  description: "Privacy Policy for Gift Vibes customers and services.",
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-gray-50 px-5 py-12 text-gray-800">
      <article className="mx-auto max-w-3xl rounded-2xl bg-white p-6 shadow-sm sm:p-10">
        <h1 className="mb-3 text-3xl font-bold">
          Privacy Policy
        </h1>

        <p className="mb-8 text-sm text-gray-500">
          Gift Vibes | Last Updated: December 9, 2026
        </p>

        <section className="space-y-6 leading-7">
          <div>
            <h2 className="mb-2 text-xl font-semibold">1. Introduction</h2>
            <p>
              Welcome to Gift Vibes. We respect your privacy and
              are committed to protecting your personal information.
              This policy explains how we collect and use customer
              information.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-xl font-semibold">
              2. Information We Collect
            </h2>
            <p>When you place an order, we may collect:</p>
            <ul className="list-disc pl-6">
              <li>Your name</li>
              <li>Mobile phone number</li>
              <li>Delivery address</li>
              <li>Order and purchase details</li>
            </ul>
          </div>

          <div>
            <h2 className="mb-2 text-xl font-semibold">
              3. How We Use Your Information
            </h2>
            <p>We use customer information only for:</p>
            <ul className="list-disc pl-6">
              <li>Processing and confirming orders</li>
              <li>Arranging product delivery</li>
              <li>Contacting customers about their orders</li>
              <li>Providing customer support</li>
            </ul>
            <p className="mt-2">
              We do not use customer personal information for
              advertising or marketing purposes.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-xl font-semibold">
              4. Information Sharing
            </h2>
            <p>
              We do not sell or rent customer personal information.
              Necessary information may be shared with delivery
              companies or service providers solely to fulfill
              customer orders.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-xl font-semibold">
              5. Data Security
            </h2>
            <p>
              We take reasonable measures to protect customer
              information against unauthorized access, misuse,
              or disclosure.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-xl font-semibold">
              6. Data Retention
            </h2>
            <p>
              Customer information is retained only as long as
              necessary for order processing, customer support,
              and applicable legal requirements.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-xl font-semibold">
              7. Your Privacy Rights
            </h2>
            <p>
              Customers may request access to, correction of,
              or deletion of their personal information,
              subject to applicable legal requirements.
            </p>
          </div>

          <div>
            <h2 className="mb-2 text-xl font-semibold">
              8. Contact Us
            </h2>
            <p>
              For privacy-related questions or requests,
              please contact Gift Vibes through our official
              Facebook Page.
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
