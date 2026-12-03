import {
  AUTO_ACCEPT_AFTER_INSPECTION,
  INSPECTION_BUSINESS_DAYS,
  PAYMENT_PROVIDER,
  PLATFORM_FEE,
} from '../domain/commercialPolicy';

/**
 * Legal documents for the public site.
 *
 * OPERATOR must hold the details of the legal entity that runs Alongby. These are
 * required by the GDPR (identity and contact details of the controller) and by Greek
 * e-commerce law. Have a lawyer review all documents before relying on them.
 */
export const OPERATOR = {
  /** As registered in the Greek General Commercial Registry (GEMI). */
  legalName: 'Nikolaos Kalogerogiannis',
  registeredName: 'ΚΑΛΟΓΕΡΟΓΙΑΝΝΗΣ ΝΙΚΟΛΑΟΣ ΤΟΥ ΔΗΜΗΤΡΙΟΥ',
  legalForm: 'sole proprietorship',
  distinctiveTitle: 'RAINBYTE',
  tradingName: 'Alongby',
  address: 'Fleming 101, 188 63 Perama, Piraeus, Greece',
  vatNumber: 'EL137914552',
  gemiNumber: '153732409000',
  /** General contact and legal notices. */
  email: 'hello@rainbyte.studio',
  /** Support, account and data requests, complaints and content reports. */
  supportEmail: 'help@rainbyte.studio',
  phone: '+30 213 005 8091',
};

export const LEGAL_UPDATED = '3 December 2026';

export type LegalBlock = string | { list: string[] };
export interface LegalSection {
  heading: string;
  body: LegalBlock[];
}
export interface LegalDocument {
  slug: 'terms' | 'privacy' | 'cookies';
  title: string;
  intro: string;
  sections: LegalSection[];
}

export const operatorLine = () =>
  `${OPERATOR.legalName} (${OPERATOR.registeredName}), ${OPERATOR.legalForm} trading as ${OPERATOR.distinctiveTitle}, GEMI ${OPERATOR.gemiNumber}, VAT ${OPERATOR.vatNumber}`;

const contactLine = () =>
  `${operatorLine()}, ${OPERATOR.address}. Email: ${OPERATOR.email} (general), ${OPERATOR.supportEmail} (support). Phone: ${OPERATOR.phone}.`;

const fee = `${PLATFORM_FEE.percentage}%`;
const professionalPays = PLATFORM_FEE.payer === 'professional';

export const TERMS: LegalDocument = {
  slug: 'terms',
  title: 'Terms of Service',
  intro:
    'These terms govern your use of Alongby, a platform that helps clients find digital and creative professionals and agree on project terms. By creating an account you accept them.',
  sections: [
    { heading: '1. Who we are', body: [`Alongby is operated by ${contactLine()}`] },
    {
      heading: '2. What Alongby does',
      body: [
        'Alongby lets clients describe a project, invites suitable professionals to quote, shares a short list with the client and provides tools to agree a proposal and a contract.',
        'The service agreement for a project is made between the client and the professional. Alongby operates the platform and is not a party to that agreement, does not perform the work and does not guarantee its result.',
      ],
    },
    {
      heading: '3. Accounts',
      body: [
        {
          list: [
            'You must be at least 18 and able to enter into contracts. Professionals act in the course of their business.',
            'Keep the information in your account and profile accurate and up to date.',
            'You are responsible for activity under your account. Tell us promptly if you suspect unauthorised use.',
            'One person or business per account. Accounts may not be transferred.',
          ],
        },
      ],
    },
    {
      heading: '4. Briefs, quotes, proposals and contracts',
      body: [
        'A brief and its budget are indicative. A quote is an offer to discuss and does not bind either party.',
        'The terms of an engagement are those in the proposal accepted by both parties and the resulting contract. Once accepted, a proposal is locked; later changes require a new version accepted by both parties.',
        'Professionals decide whether to quote. Clients decide whom to choose. Alongby never assigns a professional on a client’s behalf.',
      ],
    },
    {
      heading: '5. Matching and ranking',
      body: [
        'Eligible professionals are ranked on services and skills, relevant experience, availability, budget fit, track record and current workload. The main parameters and their weight are described on the For professionals page.',
        'Alongby may use AI to check briefs and to explain the ranking to administrators. An administrator decides which professionals are invited. Placement cannot be bought.',
      ],
    },
    {
      heading: '6. Fees and payments',
      body: [
        professionalPays
          ? `Clients pay the price set in the accepted proposal and no platform fee. Professionals pay Alongby a platform fee of ${fee} of each payment they receive. The fee and the net amount are shown in every proposal before acceptance and are fixed for that proposal version.`
          : `A platform fee of ${fee} is added to each client payment and shown in every proposal before acceptance.`,
        `Projects run in two phases. Each phase is paid before it starts. When online payments are available, they are processed by ${PAYMENT_PROVIDER.name}, a licensed payment service provider, under its own terms. Alongby does not hold client funds.`,
        `After a phase is delivered, the client has ${INSPECTION_BUSINESS_DAYS} business days to accept it or request the revisions included in the proposal.${
          AUTO_ACCEPT_AFTER_INSPECTION ? ' If the client does not respond within that period, the phase is treated as accepted and the payment is released to the professional.' : ''
        }`,
        'Online payment collection is not yet open. Until it is, no payment is taken through Alongby.',
      ],
    },
    {
      heading: '7. Acceptable use',
      body: [
        {
          list: [
            'No unlawful, misleading, infringing or offensive content.',
            'No contact details or payment requests intended to take an engagement found on Alongby off the platform to avoid the fee.',
            'No attempts to access other users’ data, interfere with the service or test its security without written permission.',
            'Do not put personal data of other people in briefs or messages unless you are entitled to share it.',
          ],
        },
        `You can report content you believe is illegal to ${OPERATOR.supportEmail}. We review reports and tell the person affected what we decided and why.`,
      ],
    },
    {
      heading: '8. Content and intellectual property',
      body: [
        'You keep the rights in what you upload. You give Alongby a non-exclusive licence to store, display and process it only to operate the platform.',
        'Ownership of the work created in a project is governed by the contract between the client and the professional.',
        'The Alongby name, design and software belong to the operator.',
      ],
    },
    {
      heading: '9. Confidentiality',
      body: ['Briefs are visible only to Alongby administrators and to the professionals invited to quote. Professionals must keep briefs confidential and use them only to decide whether to quote and to deliver the work.'],
    },
    {
      heading: '10. Suspension and closure',
      body: [
        'You may close your account at any time from your profile page, unless an engagement is ongoing. Projects that have not reached selection are cancelled and open quotes withdrawn. Records of accepted proposals and contracts are kept as described in the Privacy Policy.',
        'We may suspend or close an account that breaches these terms or the law. Except in urgent cases, professionals receive a statement of reasons at least 30 days before termination, as the EU Platform-to-Business Regulation requires.',
      ],
    },
    {
      heading: '11. Liability',
      body: [
        'Alongby is provided with reasonable care and skill. We do not guarantee that a suitable professional will be found or that a project will succeed.',
        'Nothing in these terms limits liability that cannot be limited by law, including for intent or gross negligence, or the mandatory rights of consumers.',
      ],
    },
    {
      heading: '12. Complaints',
      body: [
        `Send complaints to ${OPERATOR.supportEmail}. We acknowledge them promptly and aim to reply within 15 days. Consumers in the EU can also use their national consumer bodies.`,
      ],
    },
    {
      heading: '13. Changes',
      body: ['We will give at least 15 days’ notice of material changes by email or in the app. Continuing to use Alongby after that date means you accept the updated terms.'],
    },
    {
      heading: '14. Law and courts',
      body: ['These terms are governed by Greek law. The courts of Piraeus have jurisdiction, without prejudice to mandatory rules that protect consumers.'],
    },
  ],
};

export const PRIVACY: LegalDocument = {
  slug: 'privacy',
  title: 'Privacy Policy',
  intro: 'This policy explains what personal data Alongby processes, why, for how long and what rights you have under the EU General Data Protection Regulation (GDPR).',
  sections: [
    { heading: '1. Controller', body: [`The controller is ${contactLine()}`] },
    {
      heading: '2. Data we process',
      body: [
        {
          list: [
            'Account data: name, email address, role and sign-in identifiers.',
            'Profile data: for professionals, title, services, skills, experience, portfolio, languages, availability and minimum budget; for clients, contact and business details you provide.',
            'Project data: briefs, attachments, quotes, proposals, change requests, contract acceptances and typed signatures, notifications and activity records.',
            'Technical data: security and error logs, including IP address and device information, kept for a limited time.',
          ],
        },
      ],
    },
    {
      heading: '3. Why we use it',
      body: [
        {
          list: [
            'To provide the platform and perform our agreement with you (Art. 6(1)(b) GDPR): accounts, matching, invitations, proposals, contracts and notifications.',
            'For our legitimate interests (Art. 6(1)(f)): security, fraud prevention, improving the service and keeping an audit trail of agreements.',
            'To meet legal obligations (Art. 6(1)(c)): tax, accounting and responding to lawful requests.',
          ],
        },
      ],
    },
    {
      heading: '4. AI assistance',
      body: [
        'Alongby uses Google’s Gemini models on Vertex AI to check briefs before submission and to give administrators an explained ranking of eligible professionals. Requests are processed in Google Cloud’s EU multi-region.',
        'Only the project scope is sent: names, business names, contact details, links, attachments, countries and ratings are removed, and professionals are referred to by anonymous labels. Please keep personal details out of the brief description.',
        'AI output is advisory. No decision with legal or similarly significant effect is made solely by automated means: an administrator decides every invitation (Art. 22 GDPR). Google does not use this data to train its models, under its Google Cloud terms.',
      ],
    },
    {
      heading: '5. Who receives your data',
      body: [
        {
          list: [
            'Other users, as the service requires: invited professionals see the brief; clients see quotes and the profiles of short-listed professionals; both parties see their proposal and contract.',
            'Google Cloud and Firebase (Google LLC / Google Ireland), our hosting, database, authentication, functions and AI provider, acting as processor.',
            `${PAYMENT_PROVIDER.name}, when online payments open, as an independent controller for payment and identity checks.`,
            'Authorities, where the law requires it.',
          ],
        },
        'We do not sell personal data and do not use it for advertising.',
      ],
    },
    {
      heading: '6. International transfers',
      body: ['The Alongby database and server functions are hosted by Google in the United States (us-west1). Transfers rely on the EU–US Data Privacy Framework, under which Google LLC is certified, and on the Standard Contractual Clauses in Google’s data processing terms.'],
    },
    {
      heading: '7. How long we keep it',
      body: [
        {
          list: [
            'Account and profile data: while your account is open. When you close your account, it is deleted immediately, except what is listed below.',
            'Accepted proposals, contracts, signatures and their audit trail: for the duration of the engagement and as long as claims can be brought or tax and commercial law requires, generally up to 10 years.',
            'Draft briefs never submitted: deleted with your account.',
            'Security logs: up to 12 months.',
          ],
        },
      ],
    },
    {
      heading: '8. Your rights',
      body: [
        `You can ask for access, rectification, erasure, restriction, portability and object to processing based on legitimate interests. Write to ${OPERATOR.supportEmail}; we reply within one month.`,
        'You can close your account yourself at any time from your profile page (Close account). This deletes your account and personal data straight away, except the records listed in section 7.',
        'You can complain to the Hellenic Data Protection Authority (www.dpa.gr) or the authority where you live.',
      ],
    },
    { heading: '9. Security', body: ['Access is limited by role and enforced by server-side rules; sensitive workflows run on our servers; data is encrypted in transit and at rest by Google Cloud.'] },
    { heading: '10. Children', body: ['Alongby is not intended for anyone under 18.'] },
    { heading: '11. Changes', body: ['We will post updates here and tell you by email or in the app about material changes.'] },
  ],
};

export const COOKIES: LegalDocument = {
  slug: 'cookies',
  title: 'Cookie Policy',
  intro: 'Alongby uses only storage that is strictly necessary for the site to work or that remembers a choice you made. We do not use analytics, advertising or tracking cookies, so we do not ask for cookie consent.',
  sections: [
    {
      heading: 'What we store on your device',
      body: [
        {
          list: [
            'Sign-in session (Firebase Authentication, stored in your browser’s IndexedDB): keeps you signed in. Strictly necessary. Removed when you sign out.',
            'Theme preference (localStorage key "alongby-theme"): remembers light, dark or system appearance. Set only when you choose a theme.',
            'Our hosting provider may set technical cookies needed for security and to deliver the site.',
          ],
        },
      ],
    },
    {
      heading: 'Your choices',
      body: ['You can clear site data in your browser settings at any time. If you block necessary storage, you will not be able to sign in.'],
    },
    {
      heading: 'Changes',
      body: ['If we ever add analytics or other non-essential cookies, we will ask for your consent first and update this page.'],
    },
  ],
};

export const LEGAL_DOCUMENTS = { terms: TERMS, privacy: PRIVACY, cookies: COOKIES } as const;
