// O tema do admin: a aparência da loja vira variáveis CSS e a cor principal do Quasar (spec 009b).
import { DEFAULT_THEME, type ThemeTokens } from '@foodflow/contracts';
import { defineStore } from 'pinia';
import { setCssVar } from 'quasar';
import { ref } from 'vue';
import { api } from '../boot/api';
import { adminThemeVars } from '../theme/admin-theme';

export const useThemeStore = defineStore('theme', () => {
  const tokens = ref<ThemeTokens>({ ...DEFAULT_THEME });
  const logoUrl = ref<string | null>(null);
  const coverUrl = ref<string | null>(null);

  /** Grava as variáveis no :root e troca a cor principal do Quasar. */
  function apply(next: ThemeTokens) {
    const vars = adminThemeVars(next);
    for (const [name, value] of Object.entries(vars)) {
      document.documentElement.style.setProperty(name, value);
    }
    setCssVar('primary', vars['--ff-primary']);
    tokens.value = { ...next };
  }

  /** Qualquer falha (403 incluído) cai no tema padrão, sem erro na tela. */
  async function load() {
    try {
      const appearance = await api.getAppearance();
      logoUrl.value = appearance.logoUrl;
      coverUrl.value = appearance.coverUrl;
      apply(appearance.theme);
    } catch {
      logoUrl.value = null;
      coverUrl.value = null;
      apply(DEFAULT_THEME);
    }
  }

  return { tokens, logoUrl, coverUrl, apply, load };
});
