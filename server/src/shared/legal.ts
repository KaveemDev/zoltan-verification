/**
 * LEGAL TEXT SHOWN TO CUSTOMERS. Your lawyer can edit the wording below.
 *
 * When you change ANY text in this file, also change LEGAL_TEXT_VERSION (e.g. to today's date).
 * The version is stored with each agreement, so you can always prove which wording a customer saw.
 * Placeholders in {curly braces} are filled in automatically.
 */
export const LEGAL_TEXT_VERSION = '2026-12-21';

export const LEGAL_TEXT = {
  /** Shown next to the checkbox at the end of the agreement. */
  agreementConsent: 'I have read and understood the agreement above, and I agree to its terms.',

  /** Shown next to the checkbox at the end of the Customer Satisfaction Letter. */
  satisfactionConsent:
    'I have read and understood the Customer Satisfaction & Assistance Confirmation Letter above, and I confirm its statements.',

  /** Shown before the selfie video. Mentions the DPDP Act, 2023. */
  recordingNotice:
    'We will record a short selfie video of you confirming this agreement. ' +
    'It is stored securely and used only as proof of your consent. ' +
    '{businessName} processes this video and your other personal data under the ' +
    'Digital Personal Data Protection Act, 2023, keeps it only as long as needed for this purpose ' +
    'or as required by law, and you can ask us to delete it at any time.',

  satisfactionRecordingNotice:
    'We will record a short selfie video of you confirming this Customer Satisfaction & Assistance Confirmation Letter. ' +
    'It is stored securely and used only as proof of your confirmation. ' +
    '{businessName} processes this video and your other personal data under the ' +
    'Digital Personal Data Protection Act, 2023, keeps it only as long as needed for this purpose ' +
    'or as required by law, and you can ask us to delete it at any time.',

  recordingConsent: 'I agree to record a short confirmation video.',

  /**
   * Client Declaration from Zoltan's paper agreement, word for word. The customer must tick every
   * one before signing; the ticked list goes into the audit trail and onto the signed PDF.
   */
  declarations: [
    'I have carefully read and understood every page of this Agreement.',
    'I understand that Zoltan Global does not guarantee visa approval.',
    'I understand that the Embassy or Immigration Authority has the sole authority to approve or refuse my application.',
    'I confirm that every document submitted by me is genuine, authentic, and legally obtained.',
    'I understand that submitting false or forged documents may result in refusal, legal action, immigration bans, or prosecution, and I shall be solely responsible.',
    'I understand that professional consultancy fees paid to Zoltan Global are non-refundable once work has commenced.',
    'I authorize Zoltan Global to prepare, process, submit, and communicate with Embassies, Consulates, Visa Application Centres, Airlines, Hotels, Insurance Companies, and other relevant authorities on my behalf where permitted.',
    'I agree to provide any additional documents requested by the Embassy or the Company within the prescribed time.',
    'I voluntarily sign this Agreement without pressure, coercion, or undue influence.',
    'I accept all the terms and conditions mentioned in this Agreement.',
  ],

  /**
   * Customer Satisfaction & Assistance Confirmation Letter acknowledgements, verbatim from the
   * provided letter. Stored in the audit trail and printed on the signed PDF verification page.
   */
  satisfactionDeclarations: [
    'Application & Document Review: I have reviewed my application and supporting documents carefully. To the best of my knowledge, all information provided is accurate and complete. If any changes, corrections, clarifications, or additional documents are required before submission, I understand that these must be addressed accordingly.',
    'Additional Documents: I understand that the Embassy, Consulate, immigration authority, or any other relevant authority may request additional documents, information, clarification, or updated documents at any stage of the application process. I agree to provide such documents or information whenever required.',
    'Final Review Before Submission: I understand that I should ensure that all required information and documents are properly reviewed and finalized before the application is submitted. Any necessary changes or additions should be completed before submission wherever possible.',
    'Embassy Decision: I fully understand that the final decision regarding my application is solely at the discretion of the Embassy, Consulate, immigration authority, or other competent authority. No individual or agency can guarantee the outcome of the application.',
    'No Guarantee of Approval: I acknowledge that the review, guidance, and assistance provided in relation to my application do not constitute a guarantee of visa approval, application approval, or any particular outcome. The final decision rests entirely with the concerned authority.',
    'Decision & Updates: Once the application has been submitted and the final decision is made and received from the Embassy or relevant authority, I understand that I will be updated accordingly.',
    'Processing Time: I understand that the processing time is determined by the Embassy or relevant authority and may vary depending on the circumstances of the application. Any delay caused by the Embassy, Consulate, immigration authority, or other external circumstances is beyond the control of the parties assisting with the application.',
    "Applicant's Responsibility: I agree to provide any additional information, documents, explanations, or clarifications that may be required and understand that timely cooperation is important for the processing of my application.",
    'Acknowledgement: I confirm that I have reviewed the application and supporting documents and have been informed of the above conditions. I understand that the final outcome is determined solely by the concerned authority and that no guarantee of approval has been provided.',
  ],

  /** Shown above the signature box. */
  signatureNotice:
    'By signing below, you are signing this agreement electronically. ' +
    'Your electronic signature has the same effect as a handwritten one.',

  satisfactionSignatureNotice:
    'By signing below, you are signing this Customer Satisfaction & Assistance Confirmation Letter electronically. ' +
    'Your electronic signature has the same effect as a handwritten one.',

  /** Contact shown on the privacy page for questions and deletion requests. */
  privacyContactEmail: 'privacy@example.com',
} as const;

export const fillLegal = (text: string, vars: Record<string, string>) =>
  text.replace(/\{(\w+)\}/g, (m, k: string) => vars[k] ?? m);
