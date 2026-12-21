import {plugin} from '../scripts/demo.mjs'
import vue from '@vitejs/plugin-vue'
const proxy=Object.fromEntries(['/rpc','/asset','/api','/events'].map(path=>[path,{target:'http://127.0.0.1:8876',changeOrigin:true}]))
export default {plugins:[vue(),plugin],server:{proxy},build:{rollupOptions:{output:{entryFileNames:'app.js',assetFileNames:'app.[ext]'}}}}