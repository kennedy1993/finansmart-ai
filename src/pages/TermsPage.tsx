import { termsOfUse } from '@/legal/documents';
import { LegalDocumentPage } from './LegalDocumentPage';

export default function TermsPage() {
  return <LegalDocumentPage document={termsOfUse} />;
}
