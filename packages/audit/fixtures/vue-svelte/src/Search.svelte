<script>
  export let items = []
  let q = ''
  $: shown = items.filter((i) => i.title.toLowerCase().includes(q.toLowerCase()))
  const year = '٢٠٢4'
</script>

<input class="pl-8 rounded-r-lg" bind:value={q} placeholder="بحث" />
{#if shown.length}
  <ul class="border-l-2">
    {#each shown as item}
      <li class:active={item.active} style="margin-left: 8px">{item.title}</li>
    {/each}
  </ul>
{/if}

<style>
  ul { padding-left: 0; text-align: left; }
</style>
