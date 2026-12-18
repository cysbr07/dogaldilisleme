# SciFact | Bilimsel iddialar için makale erişimi

ZIP dosyasının tümünü bir klasöre çıkarın. Arama için İngilizce bir iddia girin. Örnek sorgu olarak “Exercise improves cognitive function.” kullanılabilir.

## Çalıştırma

- **SciFact.html** dosyasını Chrome veya Edge ile açın. Kurulum gerekmez. Bu sürüm 5.183 makalede BM25 araması yapar. Diğer dört yöntemin kayıtlı sonuçlarını 300 test iddiası üzerinde gösterebilir.
- **BASLAT.cmd** Windows üzerinde beş yöntemi yeni sorgular için çalıştırır. Python 3.12 ve ilk kurulumda internet gerekir. Başlatıcı sanal ortamı oluşturur, bağımlılıkları yükler, eksik modelleri indirir ve dosya özetlerini denetler. Ardından http://127.0.0.1:8765/ adresini açar. Sunucuyu kapatmak için terminalde Ctrl+C kullanın.
- **sonuc-raporu.pdf** yöntemleri ve sonuçları bir sayfada özetler.

## Komut satırı

Python 3.12 ile proje klasöründen çalıştırın. Python komutlarını aynı sanal ortamda yürütün.

```text
python -m pip install -r requirements.txt
python models.py
python retrieval.py
python server.py --open
```

İndeksler eksikse retrieval.py başlık ve özetlerden vektörleri yeniden üretir. CPU ile bu işlem birkaç dakika sürebilir. Modellerin sürümleri ve SHA-256 değerleri assets.lock.json içindedir.

## Deney ve doğrulama

- `python audit.py` veri kümesindeki kimlikleri, sorguları, etiketleri ve geliştirme ayrımını denetler. 809 eğitim sorgusundan 871 ve 1291 numaralı iki sorgu normalleştirme sonrasında test metinleriyle çakıştığı için dışarıda kalır. 163 geliştirme sorgusunun kimlikleri arşivdeki BGE geliştirme sıralamasından alınmıştır.
- `python experiment.py --saved` kayıtlı ilk 10 sonuçtan Recall@5, Recall@10, MRR@10 ve nDCG@10 hesaplar.
- `python experiment.py --count 5` ilk beş sorguyu modellerle çalıştırır. Tüm test kümesi için `python experiment.py` kullanın. Sonuçlar live-300.json dosyasına yazılır. matches, ilk 10 belgenin kimlik ve sırasının kayıtlarla birebir eşleştiği sorgu sayısıdır.
- `node test.mjs` tarayıcıdaki BM25 kodunu 300 sorguda sınar ve kayıtlı beş yöntemin ölçülerini kontrol eder. `node offline.mjs` HTML sürümünü HTML ve JavaScript kaynaklarından yeniden üretir. Bu iki komut için Node.js gerekir.

## Veriler ve kapsam

[BEIR SciFact](https://huggingface.co/datasets/BeIR/scifact) verileri CC BY-SA 4.0 lisanslıdır. Makale kimlikleri, başlıklar ve özetler arayüz için JSON biçimine dönüştürülmüştür. Veri kümesinin özgün çalışması Wadden vd. (2020), değerlendirme çerçevesi Thakur vd. (2021) tarafından yayımlanmıştır.

Arayüzdeki deney tablosu ve karşılaştırmalar benchmark.json içindeki önceki deney kayıtlarını gösterir. Python kodu, eksik kaynakların yerine belgelenen ayarlarla yeniden yazılmıştır. Deney komutu beş ana yöntemi sabit ayarlarla sınar. İlk çalışmadaki parametre taraması, ek varyantlar ve donanım hız ölçümleri bu komutun kapsamı dışındadır. Model ağırlıkları yeniden eğitilmez.

OpenAI Codex proje tasarımı, araştırma, yazılım, deneyler, hata giderme, görselleştirme ve raporlamada kullanılmıştır. Eksik kodun yeniden oluşturulması ve testler de bu araçla yapılmıştır.
