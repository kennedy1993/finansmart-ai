import { Compass } from 'lucide-react';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Feedback';

export default function NotFoundPage() {
  return (
    <EmptyState
      icon={Compass}
      title="Página não encontrada"
      description="O endereço acessado não existe no FinanSmart AI."
      action={<ButtonLink to="/">Voltar ao dashboard</ButtonLink>}
      className="py-24"
    />
  );
}
