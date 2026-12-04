import React, { useState } from 'react';
import { InstallAppButton } from './InstallAppButton';
import { ShieldCheck, FileText, Lock, RotateCcw, Mail, X, ExternalLink, CreditCard } from 'lucide-react';

type DocKey = 'terms' | 'privacy' | 'refund' | 'contact';

const SUPPORT_EMAIL = 'support@ecomresearchpro.app';
const LAST_UPDATED = 'December 1, 2026';

interface Doc {
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  sections: Array<{ heading: string; body: React.ReactNode }>;
}

const DOCS: Record<DocKey, Doc> = {
  terms: {
    title: 'Terms of Service',
    subtitle: `Last updated: ${LAST_UPDATED}`,
    icon: FileText,
    sections: [
      {
        heading: '1. Acceptance of Terms',
        body: (
          <>
            By accessing or using <strong>Mk EcomResearch Pro</strong> ("the Service", "we", "us"), you agree to be
            bound by these Terms of Service. If you do not agree with any part of these terms, please do not use
            the Service.
          </>
        ),
      },
      {
        heading: '2. What the Service Provides',
        body: (
          <>
            Mk EcomResearch Pro is a product-research analytics tool for Amazon FBA and Shopify sellers. It provides
            estimated fees, profit margins, demand and saturation scores, brand-gating risk indicators and curated
            winning-product data. All figures are <strong>estimates for informational purposes only</strong> and do
            not constitute financial, legal, tax or business advice. We do not guarantee that any product will be
            profitable, that any estimate is accurate, or that you will achieve any particular result.
          </>
        ),
      },
      {
        heading: '3. Accounts & Access',
        body: (
          <>
            You are responsible for keeping your login credentials confidential and for all activity under your
            account. Access codes, invite codes and shared credentials must not be resold or published publicly. We
            may suspend or terminate accounts that abuse the Service, attempt to bypass usage limits, scrape the
            Service, or breach these terms.
          </>
        ),
      },
      {
        heading: '4. Subscriptions, Billing & Cancellation',
        body: (
          <>
            Paid plans are billed on a recurring monthly basis at the price shown at checkout (currently US$19 per
            month). Payments are processed by <strong>Paddle.com Market Ltd</strong> acting as our Merchant of
            Record; Paddle's own terms also apply to the payment transaction. You may cancel at any time from your
            account or by contacting support — cancellation stops future renewals and access continues until the end
            of the paid period. Prices may change with advance notice.
          </>
        ),
      },
      {
        heading: '5. Free Plan Limits',
        body: (
          <>
            The free tier provides a limited preview of the catalogue (currently the first 5 products per
            platform). Limits may change to protect service availability and API costs.
          </>
        ),
      },
      {
        heading: '6. Acceptable Use & Intellectual Property',
        body: (
          <>
            The Service, including its software, design, scoring models and curated database, is owned by us and
            protected by intellectual-property laws. You may use the data for your own internal business research,
            but you may not resell, redistribute, mirror or create a competing dataset from the Service. Automated
            bulk extraction, reverse-engineering and resale of API access are prohibited.
          </>
        ),
      },
      {
        heading: '7. Third-Party Data',
        body: (
          <>
            The Service combines data from third-party sources (including public marketplace listings and live
            storefronts). We do not control and are not responsible for the accuracy, availability or content of
            third-party data. Trademarks such as Amazon and Shopify belong to their respective owners; we are not
            affiliated with, endorsed by or sponsored by them.
          </>
        ),
      },
      {
        heading: '8. Limitation of Liability',
        body: (
          <>
            To the maximum extent permitted by law, the Service is provided "as is" and "as available" without
            warranties of any kind. We are not liable for any indirect, incidental, special, consequential or
            punitive damages, or for lost profits or business opportunities, arising from your use of the Service.
            Our total aggregate liability is limited to the amount you paid us in the 12 months preceding the claim.
          </>
        ),
      },
      {
        heading: '9. Changes & Governing Law',
        body: (
          <>
            We may update these terms from time to time; material changes will be announced in-app. Continued use
            after an update constitutes acceptance. These terms are governed by the laws of the Islamic Republic of
            Pakistan, without regard to conflict-of-law rules.
          </>
        ),
      },
      {
        heading: '10. Contact',
        body: (
          <>
            Questions about these terms? Email <strong>{SUPPORT_EMAIL}</strong> — we reply within 1–2 business days.
          </>
        ),
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    subtitle: `Last updated: ${LAST_UPDATED}`,
    icon: Lock,
    sections: [
      {
        heading: '1. Information We Collect',
        body: (
          <>
            <strong>Account data:</strong> name, email address and a hashed password when you sign up.
            <br />
            <strong>Usage data:</strong> saved products, watchlists, search queries, currency/locale preferences and
            device identifiers used to keep you signed in.
            <br />
            <strong>Payment data:</strong> handled entirely by Paddle (our Merchant of Record). We never see or store
            your full card number or CVV.
            <br />
            <strong>Technical data:</strong> IP address, browser type and basic logs used for security and abuse
            prevention.
          </>
        ),
      },
      {
        heading: '2. How We Use Your Data',
        body: (
          <>
            To provide and secure the Service, personalise your research workspace (saved products, comparisons),
            process subscriptions, prevent abuse of free limits, respond to support requests, and send essential
            service emails (receipts, access issues). We do <strong>not</strong> sell your personal data.
          </>
        ),
      },
      {
        heading: '3. Cookies & Local Storage',
        body: (
          <>
            We use strictly-necessary cookies and browser local storage for session authentication, owner access and
            UI preferences. No third-party advertising or tracking cookies are used.
          </>
        ),
      },
      {
        heading: '4. Data Sharing',
        body: (
          <>
            We share data only with processors needed to run the Service: our hosting and database providers
            (e.g. Vercel, Supabase), Paddle for payments, and email delivery providers. Each is bound by
            confidentiality and data-protection obligations.
          </>
        ),
      },
      {
        heading: '5. Data Retention & Security',
        body: (
          <>
            Account data is kept while your account is active and deleted or anonymised on request. Data is
            transmitted over HTTPS and passwords are stored using salted hashing. No system is perfectly secure, so
            please use a strong unique password.
          </>
        ),
      },
      {
        heading: '6. Your Rights',
        body: (
          <>
            You may request access to, correction of, or deletion of your personal data, and you may export or
            delete your saved products at any time. Email <strong>{SUPPORT_EMAIL}</strong> and we will action
            requests within 30 days.
          </>
        ),
      },
      {
        heading: '7. Children',
        body: <>The Service is intended for business users aged 18 or older and is not directed to children.</>,
      },
      {
        heading: '8. Contact',
        body: (
          <>
            Privacy questions or data requests: <strong>{SUPPORT_EMAIL}</strong>.
          </>
        ),
      },
    ],
  },
  refund: {
    title: 'Refund Policy',
    subtitle: `Last updated: ${LAST_UPDATED}`,
    icon: RotateCcw,
    sections: [
      {
        heading: '1. 7-Day Money-Back Guarantee',
        body: (
          <>
            If Mk EcomResearch Pro is not a good fit for you, request a refund within <strong>7 days</strong> of your
            first payment and we will refund that payment in full — no lengthy questions asked.
          </>
        ),
      },
      {
        heading: '2. How to Request a Refund',
        body: (
          <>
            Email <strong>{SUPPORT_EMAIL}</strong> from the address on your account with your order/receipt ID and
            the word "Refund". You will receive a confirmation within 1–2 business days and the money is returned to
            your original payment method, typically within 5–10 business days (timing depends on your bank or card
            issuer).
          </>
        ),
      },
      {
        heading: '3. Renewals & Cancellations',
        body: (
          <>
            Subscriptions renew automatically each month until cancelled. You can cancel any time; access continues
            until the end of the already-paid billing period. Renewal charges are refundable within 7 days of the
            renewal date if the plan was unused, or if you cancelled before the renewal and were charged in error.
          </>
        ),
      },
      {
        heading: '4. Cases We Cannot Refund',
        body: (
          <>
            Refunds are not available for: requests made after 7 days from the initial purchase; accounts
            terminated for abuse, sharing of credentials, resale of data, or attempts to bypass plan limits; and
            repeated refund requests from the same user.
          </>
        ),
      },
      {
        heading: '5. Payments & Merchant of Record',
        body: (
          <>
            All payments are processed by <strong>Paddle.com Market Ltd</strong>, our Merchant of Record. Paddle
            appears on your bank statement and handles the refund transaction. If you have a billing dispute you may
            also contact Paddle support directly, quoting your Paddle order ID.
          </>
        ),
      },
      {
        heading: '6. Failed or Unauthorised Charges',
        body: (
          <>
            If you see an unrecognised charge, contact us immediately at <strong>{SUPPORT_EMAIL}</strong> so we can
            investigate and, where appropriate, refund the same day.
          </>
        ),
      },
    ],
  },
  contact: {
    title: 'Contact Support',
    subtitle: 'We reply within 1–2 business days (Mon–Sat)',
    icon: Mail,
    sections: [
      {
        heading: 'Email',
        body: (
          <>
            <strong>{SUPPORT_EMAIL}</strong> — for billing, access, data or technical questions. Include your account
            email and, for billing, your Paddle order ID.
          </>
        ),
      },
      {
        heading: 'Business Details',
        body: (
          <>
            Mk EcomResearch Pro — independent SaaS product research tool for Amazon FBA and Shopify sellers.
            <br />
            Operated by an individual seller-developer based in Islamabad, Pakistan.
            <br />
            Merchant of Record: Paddle.com Market Ltd, Judd House, 18–29 Mora Street, London EC1V 8BT, United
            Kingdom.
          </>
        ),
      },
      {
        heading: 'Before You Write',
        body: (
          <>
            Most access problems are solved by reloading the page or re-entering your VIP invite code in Settings.
            Plan changes, invoice copies and refunds are actioned from the email address on your account.
          </>
        ),
      },
    ],
  },
};

const LegalModal: React.FC<{ docKey: DocKey; onClose: () => void }> = ({ docKey, onClose }) => {
  const doc = DOCS[docKey];
  const Icon = doc.icon;
  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-950/80 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={doc.title}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-slate-700/70 bg-gradient-to-b from-slate-900 to-slate-950 shadow-2xl shadow-black/60"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-800 bg-slate-900/95 backdrop-blur">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-white truncate">{doc.title}</h3>
              <p className="text-[10px] text-slate-400 truncate">{doc.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4">
          {doc.sections.map((s) => (
            <div key={s.heading} className="space-y-1.5">
              <h4 className="text-xs font-bold text-white">{s.heading}</h4>
              <p className="text-[11.5px] leading-relaxed text-slate-300">{s.body}</p>
            </div>
          ))}

          <div className="mt-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5 flex items-center gap-2 text-[10.5px] text-slate-400">
            <CreditCard className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            Secure payments processed by Paddle — our Merchant of Record.
          </div>
        </div>
      </div>
    </div>
  );
};

export const Footer: React.FC<{ onOpenSupport?: () => void }> = ({ onOpenSupport }) => {
  const [openDoc, setOpenDoc] = useState<DocKey | null>(null);

  const links: Array<{ key: DocKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { key: 'terms', label: 'Terms of Service', icon: FileText },
    { key: 'privacy', label: 'Privacy Policy', icon: Lock },
    { key: 'refund', label: 'Refund Policy', icon: RotateCcw },
    { key: 'contact', label: 'Contact Support', icon: Mail },
  ];

  return (
    <>
      <footer className="mt-8 border-t border-slate-800/80 bg-slate-950/60 rounded-t-2xl">
        <div className="px-4 py-5 flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-center gap-x-1 gap-y-2">
            {links.map(({ key, label, icon: Icon }, i) => (
              <React.Fragment key={key}>
                {i > 0 && <span className="text-slate-700">·</span>}
                <button
                  type="button"
                  onClick={() => (key === 'contact' && onOpenSupport ? onOpenSupport() : setOpenDoc(key))}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-slate-300 hover:text-white hover:bg-slate-800/70 transition-colors"
                >
                  <Icon className="w-3.5 h-3.5 text-slate-400" />
                  {label}
                </button>
              </React.Fragment>
            ))}
            <span className="text-slate-700">·</span>
            <InstallAppButton variant="footer" />
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-3 text-[10px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="w-3 h-3 text-emerald-500" />
              Secure checkout by Paddle · 7-day money-back guarantee
            </span>
            <span className="hidden sm:inline text-slate-700">|</span>
            <span className="inline-flex items-center gap-1">
              <a href={`mailto:${SUPPORT_EMAIL}`} className="hover:text-slate-300 inline-flex items-center gap-0.5">
                {SUPPORT_EMAIL}
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            </span>
            <span className="hidden sm:inline text-slate-700">|</span>
            <span>© {new Date().getFullYear()} Mk EcomResearch Pro. All rights reserved.</span>
          </div>

          <p className="text-[10px] text-slate-600 text-center max-w-2xl mx-auto leading-relaxed">
            Mk EcomResearch Pro is an independent research tool and is not affiliated with, endorsed by, or sponsored by
            Amazon.com, Inc. or Shopify Inc. All product data and profit estimates are provided for informational
            purposes only and do not constitute financial advice.
          </p>
        </div>
      </footer>

      {openDoc && <LegalModal docKey={openDoc} onClose={() => setOpenDoc(null)} />}
    </>
  );
};
