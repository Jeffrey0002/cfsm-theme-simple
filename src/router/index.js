import { createRouter, createWebHashHistory } from 'vue-router'
import Dashboard from '../views/Dashboard.vue'
import ServerDetail from '../views/ServerDetail.vue'

// Hash routing only: /#/ dashboard, /#/server/:id detail.
// No admin/login routes in the theme; management jumps to /admin#/admin
// (built-in default theme).
export default createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', component: Dashboard },
    { path: '/server/:id', component: ServerDetail },
  ],
})
