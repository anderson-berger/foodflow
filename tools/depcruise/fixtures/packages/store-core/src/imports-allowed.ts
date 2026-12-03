import { Unit } from '@foodflow/contracts';
import { createApiClient } from '@foodflow/api-client';
import * as pricing from '@foodflow/pizza-pricing';
import * as productPricing from '@foodflow/product-pricing';
import { ref } from 'vue';
import { defineStore } from 'pinia';
import { z } from 'zod';
import { ok } from './ok.js';
export const x = [
  Unit,
  createApiClient,
  pricing,
  productPricing,
  ref,
  defineStore,
  z.literal(ok),
] as const;
