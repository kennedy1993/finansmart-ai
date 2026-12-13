import { privacyPolicy } from '@/legal/documents';
import { LegalDocumentPage } from './LegalDocumentPage';

export default function PrivacyPage() {
  return <LegalDocumentPage document={privacyPolicy} />;
}
