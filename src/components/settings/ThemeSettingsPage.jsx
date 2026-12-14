import React from 'react';
import SettingsSubHeader from './SettingsSubHeader';
import ThemeSettings from './ThemeSettings';
import { useTranslation } from '../../i18n';

const ThemeSettingsPage = () => {
  const { t } = useTranslation();
  return (
    <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-black transition-colors duration-300">
      <SettingsSubHeader title={t('settings.theme')} />
      <div className="flex-1 overflow-y-auto custom-scrollbar px-4 sm:px-5 py-5 pb-safe">
        <ThemeSettings />
      </div>
    </div>
  );
};

export default ThemeSettingsPage;
