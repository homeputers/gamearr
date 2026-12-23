import { useTranslation } from 'react-i18next';
import { BackgroundJobs } from '../components/BackgroundJobs';

export function SystemActivity() {
  const { t } = useTranslation('flow');
  return <section className="p-4">
    <h1 className="text-xl">{t('systemActivity')}</h1>
    <BackgroundJobs />
  </section>;
}