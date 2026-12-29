<script lang="ts">
  import { splitBidiTokens } from './bidi';

  let { text }: { text: string } = $props();
  let parts = $derived(splitBidiTokens(text));
</script>

{#each parts as part}{#if part.ltr}<bdi dir="ltr" class="whitespace-nowrap">{part.text}</bdi>{:else}{part.text}{/if}{/each}
