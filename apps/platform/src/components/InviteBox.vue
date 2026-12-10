<script setup lang="ts">
import type { InviteLink } from '@foodflow/contracts';
import { copyToClipboard } from 'quasar';
import { computed, onBeforeUnmount, ref } from 'vue';
import { formatDateTime } from '../tenants/format';
import { PURPOSE_LABEL, whatsappMessage } from '../tenants/whatsapp-message';

// O link só existe aqui, na memória desta tela: não vai para store, localStorage nem log.
const props = defineProps<{ invite: InviteLink; ownerName: string }>();

const message = computed(() => whatsappMessage(props.ownerName, props.invite));
const copied = ref<'link' | 'message' | null>(null);
const failed = ref(false);
let timer: ReturnType<typeof setTimeout> | undefined;

async function copy(what: 'link' | 'message') {
  failed.value = false;
  try {
    await copyToClipboard(what === 'link' ? props.invite.url : message.value);
    copied.value = what;
    clearTimeout(timer);
    timer = setTimeout(() => (copied.value = null), 2500);
  } catch {
    failed.value = true;
  }
}

onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <q-card flat bordered data-test="invite-box">
    <q-card-section>
      <div class="text-subtitle1 text-weight-medium">
        Link do dono · {{ PURPOSE_LABEL[invite.purpose] }}
      </div>
      <div class="text-caption text-grey-8">
        Vale até {{ formatDateTime(invite.expiresAt) }}. Aparece só nesta tela: copie agora.
      </div>
    </q-card-section>
    <q-card-section class="q-pt-none">
      <q-input
        :model-value="invite.url"
        readonly
        outlined
        dense
        label="Link"
        input-class="wrap"
        data-test="invite-url"
      />
      <div class="q-mt-md text-body2 bg-grey-2 q-pa-sm rounded-borders wrap" data-test="message">
        {{ message }}
      </div>
    </q-card-section>
    <q-card-actions class="q-px-md q-pb-md q-gutter-sm">
      <q-btn
        color="primary"
        icon="content_copy"
        :label="copied === 'link' ? 'Link copiado' : 'Copiar link'"
        data-test="copy-link"
        @click="copy('link')"
      />
      <q-btn
        outline
        color="primary"
        icon="content_copy"
        :label="copied === 'message' ? 'Mensagem copiada' : 'Copiar mensagem'"
        data-test="copy-message"
        @click="copy('message')"
      />
      <span v-if="failed" class="text-negative text-caption" role="alert">
        Não foi possível copiar. Selecione o texto e copie à mão.
      </span>
    </q-card-actions>
  </q-card>
</template>
