# Resimden PDF – PWA başlangıç paketi

## Özellikler
- Kameradan fotoğraf çekme
- Galeriden çoklu görsel seçme
- Sayfaları yukarı/aşağı taşıma
- 90 derece döndürme
- Sayfa silme ve listeyi temizleme
- A4 / Letter PDF oluşturma
- Sayfaya sığdırma veya sayfayı doldurma
- Telefona PDF indirme
- PWA ana ekrana ekleme altyapısı

## Vercel'e yükleme
1. ZIP dosyasını çıkarın.
2. Klasörün içeriğini bir GitHub deposuna yükleyin.
3. Vercel'de **Add New → Project** seçin.
4. GitHub deposunu içe aktarın.
5. Framework Preset: **Other** seçin.
6. Build Command ve Output Directory alanlarını boş bırakın; proje kök dizininden statik yayın yapın.
7. Deploy düğmesine basın.

## Telefona ekleme
- Android Chrome'da yayın adresini açın.
- Tarayıcı menüsünden **Uygulamayı yükle** veya **Ana ekrana ekle** seçeneğini kullanın.

## Önemli notlar
- PDF oluşturma için jsPDF CDN üzerinden yüklenir. İlk kullanımda internet bağlantısı gerekir; uygulama kütüphaneyi önbelleğe almayı dener.
- PWA ve Service Worker, HTTPS üzerinde (Vercel varsayılanı) çalışır.
- Bu başlangıç sürümünde reklam kodu yoktur.
- Çok büyük fotoğraflar telefon belleğini zorlayabilir. Gerçek cihazlarda test edilmelidir.
- Dosyalar uygulamanın kendi sunucusuna yüklenmez; PDF tarayıcı içinde oluşturulur.
