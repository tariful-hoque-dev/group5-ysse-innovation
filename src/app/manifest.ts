import type { MetadataRoute } from 'next'
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ResQNet', short_name: 'ResQNet', description: 'Flood SOS that also works by SMS and QR', lang: 'bn', start_url: '/', scope: '/', id: '/', orientation: 'portrait', display: 'standalone', background_color: '#ffffff', theme_color: '#ffffff',
    icons: [{ src: '/icons/192.png', sizes: '192x192', type: 'image/png' }, { src: '/icons/512.png', sizes: '512x512', type: 'image/png' }, { src: '/icons/maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
    shortcuts: [{ name: 'SOS', url: '/sos' }, { name: 'আমি ঠিক আছি', url: '/check' }, { name: 'QR', url: '/carry' }],
  }
}
