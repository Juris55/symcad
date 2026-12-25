# SymCad — Privātuma politika

Spēkā no: 2026-12-22 · Attiecas uz SymCad 0.13.77 un jaunākām versijām.

SymCad ir lokāla galddatora programma bez konts un bez pieslēgšanās. Dizaini un iestatījumi paliek tavā datorā. Zemāk aprakstīts, kas paliek lokāli un kas var tikt nosūtīts.

## 1. Kas paliek tavā datorā

Dizaini (`.symcad`), skices, detaļu bibliotēka, automātiskās saglabāšanas vēsture, ekrānuzņēmumi, iestatījumi un lokālā materiālu bibliotēka tiek glabāti SymCad datu mapē tavā datorā (`%APPDATA%\SymCad` Windows, lietotnes datu mape macOS un Linux). Mēs tos nesaņemam.

AI atslēga un galapunkta adrese tiek glabāta kopā ar pārējiem iestatījumiem tavā datorā.

## 2. Kas var tikt nosūtīts

- **Anonīma lietošanas statistika.** Gatavā programmā (ne izstrādes būvē) SymCad sūta nelielus skaitītājus uz `https://symcad.id.lv/api/telemetry`: sesiju skaits, kopējais un aktīvais lietošanas laiks, izmantoto komandu īsie kodi, programmas versija, operētājsistēma un arhitektūra, saskarnes valoda un nejaušs instalācijas ID. Netiek sūtīti failu nosaukumi, dizainu saturs, e-pasta adrese, konts vai aparatūras dati. Serverī netiek saglabāta IP adrese, un instalācijas ID tiek glabāts tikai kā vienvirziena hash. Statistiku var izslēgt sadaļā **Iestatījumi → Privātums**; tad savāktie skaitītāji tiek notīrīti un nekas netiek sūtīts. Izstrādes būves (`npm start`) pēc noklusējuma neko nesūta.
- **Atjauninājumu pārbaude.** Tikai tad, kad nospied **Iestatījumi → Atjauninājumi → Pārbaudīt**. SymCad pieprasa tavu norādīto avotu (piemēram, GitHub vai savu serveri) un saņem jaunākās versijas numuru, piezīmes un lejupielādes saiti. Tavu IP adresi redz tas serveris, tāpat kā jebkurā tīmekļa pieprasījumā.
- **Atjauninājuma lejupielāde.** Ja lietotājs izvēlas lejupielādēt atjauninājumu programmā, pieprasījumu saņem lejupielādes serveris (parasti GitHub Releases).
- **AI funkcijas.** Tikai tad, ja pats konfigurē AI galapunktu un izmanto AI komandu. Uzdevums, pašreizējā dizaina konteksts un pievienotais attēls tiek nosūtīts izvēlētajam pakalpojumu sniedzējam (piemēram, OpenAI). Uz to attiecas sniedzēja noteikumi un privātuma politika. Atstāj AI sadaļu tukšu, lai funkcija būtu izslēgta.
- **Kļūdu atskaites.** Netiek sūtītas automātiski. Kļūdas ekrāns ļauj nokopēt atskaiti, ko pats nosūti, ja vēlies. Diagnostikas atskaite satur versiju, platformu, ekrāna izmēru, pārlūka versiju un laika joslu un arī paliek tavā datorā, līdz to pats nosūti.
- **Saites uz kopienām.** Programmā un README ir saites uz WhatsApp un Telegram grupām un GitHub. Tās atveras tikai tad, kad pats uz tām noklikšķini; uz tām attiecas attiecīgā pakalpojuma noteikumi.

## 3. Tavi datu kontrole

- Iestatījumi: valoda, mērvienības, tēma, atjauninājumu avots, AI galapunkts un atslēga, lietošanas statistika.
- Vari izdzēst savus datus jebkurā laikā, izdzēšot SymCad datu mapi vai atsevišķus failus tajā.
- Nav konta, tāpēc nav arī konta dzēšanas procedūras.

## 4. Bērni, glabāšana un tiesiskais pamats

- SymCad nav paredzēts bērniem līdz 13 gadu vecumam.
- Mēs neglabājam dizainus vai citu saturu serveros. Lietošanas statistika tiek glabāta tikai apkopotā veidā bez personas identifikatoriem.
- Ja mums raksti (GitHub, WhatsApp, Telegram vai e-pasts), ziņu glabājam tik ilgi, cik vajadzīgs atbalsta sniegšanai. Tiesiskais pamats: mūsu likumīgā interese atbildēt uz atbalsta jautājumiem un izpildīt līgumu, ja tāds ir noslēgts.
- Ja lieto SymCad Eiropas Ekonomikas zonā, uz tevi attiecas Vispārīgā datu aizsardzības regula (GDPR). Anonīmu statistiku var izslēgt jebkurā laikā.

## 5. Kontakts

- GitHub: [Juris55/symcad](https://github.com/Juris55/symcad)
- Atbalsta grupas: [WhatsApp](https://chat.whatsapp.com/HkyARxgulJ4IDYx6qpba1Q), [Telegram](https://t.me/+bSep_eObQ-82MTk0)
- Ar GDPR jautājumiem raksti privāti ziņā uz GitHub vai kādu no atbalsta grupām.

Pirms maksas izplatīšanas vai publiskas komerciālas palaišanas izdevējam šajā sadaļā jāpievieno sava juridiskā nosaukuma un e-pasta adrese.
