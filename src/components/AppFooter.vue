<script setup>
import { site } from '../composables/useTheme.js'
</script>

<template>
  <footer class="footer">
    <a
      href="https://github.com/huilang-me/CF-Server-Monitor/"
      target="_blank" rel="noopener"
      :title="site.version ? `v${site.version}` : undefined"
    >Powered by CF Server Monitor</a>
    <span class="sep">·</span>
    <a href="/admin#/admin">管理</a>
  </footer>
</template>

<style scoped>
.footer { text-align: center; padding: 28px 0 20px; font-size: 13px; color: var(--muted); }
.footer a { color: var(--muted); text-decoration: none; }
.footer a:hover { color: var(--text); }
.sep { margin: 0 8px; }
</style>
