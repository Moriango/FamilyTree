import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import { applyTheme, loadTheme } from './themes'

applyTheme(loadTheme())
createApp(App).mount('#app')
