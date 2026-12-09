# Nevada Elektronik — tek sayfa tanıtım sitesi

Kaydırmayla ilerleyen ("scrollytelling") 3D ürün hikâyesi içeren tek sayfalık site:
**telsiz → patlatılmış görünüm → ana kart (PCB) → şehir / röle ağı**.

İçerik şu sitelerden derlenmiştir: nevada.com.tr, nevadaport.com, telsizsistemleri.com.

## Çalıştırma

Derleme adımı yoktur; statik dosyalardır. ES modülleri kullanıldığı için bir HTTP sunucusu üzerinden açın:

```bash
python3 -m http.server 8000
# http://localhost:8000
```

Herhangi bir statik barındırmada (GitHub Pages, Netlify, Nginx…) kök dizini yayınlamak yeterlidir.

## Yapı

| Dosya | İçerik |
| --- | --- |
| `index.html` | Tüm metinler ve bölümler |
| `assets/css/style.css` | Tasarım sistemi ve duyarlı düzen |
| `assets/js/main.js` | Kaydırma etkileşimleri, test, menü |
| `assets/js/scene.js` | 3D sahne — model ve dokuların tamamı kodla üretilir |
| `assets/vendor/three.bundle.min.js` | three.js (MIT), yalnızca kullanılan modüller |
| `assets/img/`, `assets/fonts/` | Görseller ve yerel fontlar (Inter, Inter Tight, JetBrains Mono — OFL) |

## Notlar

- 3D sahnedeki telsiz, Kirisun DP680'in ürün fotoğraflarından ölçeklenerek kodla modellenmiştir (resmî CAD verisi değildir). Karttaki çip yerleşimi ve ekran arayüzü temsilidir.
- WebGL yoksa ya da kullanıcı "hareketi azalt" tercihini açtıysa hikâye durağan bir sürüme düşer.
- Kare süresi uzarsa çözünürlük otomatik düşürülür; `?hq` parametresi bunu kapatır.
- `window.__nevada.step(p)` ile hikâyenin herhangi bir anı (0–1) tek kare olarak çizilebilir.
