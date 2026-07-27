# Usion Bloxorz

2007 оны сонгодог Bloxorz-ийн **бүтэн 33 үе** бүхий Usion mini app. Хамаарал
(dependency) байхгүй Canvas изометр рендер, Usion SDK-аар дамжсан хэл/загвар,
үүлэн хадгалалт болон Game Center leaderboard-тай.

> Usions (`usionthemobile`) repo руу нэг ч мөр код нэмэгдээгүй. Энэ тоглоом нь
> тусдаа host хийгддэг iframe mini app бөгөөд зөвхөн **service registry**-д
> бүртгүүлснээр платформ дээр гарч ирдэг. Дэлгэрэнгүйг [Usion дээр
> бүртгэх](#usion-дээр-бүртгэх) хэсгээс.

## Тоглох

Камер үе бүрд **гарааны цаанаас бариа руу харсан** байдлаар эргэдэг: дөрвөн
улирлын эргэлтээс (0/90/180/270°) нүх нь дэлгэцийн гүн рүү хамгийн их орох, мөн
аль болох шулуун урдаа тааралдахыг сонгоно. Улирлын эргэлт нь изометр өргөнийг
(`spanX + spanY`) өөрчлөхгүй тул **map бүтнээрээ, ижил хэмжээтэй хэвээр** харагдана.
Удирдлага камерын орон зайд тодорхойлогдсон тул эргэлтээс үл хамааран ↗ товч
блокийг үргэлж дэлгэцийн баруун дээш өнхрүүлнэ.

- **Swipe** — самбар дээр изометр тэнхлэгийн дагуу шудрах
- **Сум / WASD** — ↑ хойш, ↓ урагш, ← зүүн, → баруун
- **Дэлгэц дээрх 4 товч** — ↖ ↗ ↙ ↘ (гар утсанд)
- **Space / ⇄ товч** — блок хуваагдсан үед идэвхтэй шоог солих (шоо дээр дарж
  бас сонгоно)
- **R / ↻ товч** — үеийг эхнээс нь
- **6 оронтой код** — үе сонгох цонхноос шууд тухайн үе рүү үсрэх

## Дүрэм

Блок 1×1×2 хэмжээтэй бөгөөд ирмэгээрээ л эргэлддэг.

| Хавтан | Зан төлөв |
| --- | --- |
| `b` энгийн | Ямар ч байрлалд даана |
| `e` нүх | **Зөвхөн босоо** блокийг залгина → үе дуусна |
| `f` хэврэг | Босоо блокийн жинд хагарна → унана. Хэвтээ бол аюулгүй |
| `s` зөөлөн switch | Блокийн аль ч хэсэг, мөн салсан шоо дарж чадна |
| `h` хүнд switch | Зөвхөн бүтэн блок босоо байхад дарагдана |
| `l`, `r` | Эхэндээ **хаалттай** гүүр |
| `k`, `q` | Эхэндээ **нээлттэй** гүүр |
| `v` teleport | Босоо блокийг хоёр шоо болгон хувааж, хоёр цэг рүү илгээнэ |

Switch бүр `on` / `off` / `onoff` үйлдлээр гүүрүүдийг удирдана. Нүүдэл бүрийн
дараа: эхлээд тулгуур шалгагдана → switch ажиллана → тулгуур дахин шалгагдана
(өөрийн доорх гүүрийг хаавал унана) → дараа нь хэврэг/нүх/teleport боловсрогдоно.

Салсан хоёр шоо хажуу хажуудаа ирмэгц автоматаар нийлж хэвтээ блок болно. Ганц
шоо нүх рүү орвол унасанд тооцогдоно.

## Usion интеграци

- `Usion.init(config)` ирсний дараа эхэлнэ; host-оос гадуур бол аюулгүй fallback
- Host-ын хэл (`en` / `mn`) болон гэрэл/харанхуй загварыг дагана
- `Usion.storage` — явц (нээгдсэн үе, давсан үеүд, сүүлд тоглосон үе)
- `Usion.cloud` — үе тус бүрийн хамгийн сайн хугацаа, нүүдлийн тоо
- `Usion.leaderboard.submit(stage, …)` — хүрсэн үеийн дугаараар (1–33) friends
  болон global самбарт
- Төлбөр авахгүй (`cost: 0`), multiplayer биш

## Локал ажиллуулах

```bash
npm start
```

`http://localhost:3000` нээнэ. Usion host-гүй үед ч бүрэн тоглогдоно.

## Шалгах

```bash
npm test
npm run solve
```

`npm test` нь хөдөлгүүрийн дүрэм, рекорд, изометр проекц, UI гэрээ (index.html
дэх id, SDK script, хоёр хэлний түлхүүр) болон canonical level багцыг шалгана.
`npm run solve` нь BFS-ээр 33 үеийг бүгдийг нь шийдэж, өгөгдөл ба дүрэм
таарч байгааг батална (1-р үе — сонгодог 7 нүүдэл).

## Level pack

`levels/levels.json` нь эх тоглоомын өгөгдлийг хадгалдаг бөгөөд **өөрчлөгддөггүй**
(SHA-256-оор түгжигдсэн). Тоглоом түүнийг ажиллах үедээ `fetch` хийдэг тул
өгөгдөл нэг эх сурвалжтай хэвээр байна.

- 33 үеийн 15×10 геометр ба эхлэх байрлал
- 6 оронтой stage code
- switch → bridge холбоос, teleport очих цэгүүд

Координат `[x, y]`, зүүн дээд булан `[0, 0]`. `switches` болон `splits`
object-ийн key нь эх Flash өгөгдлийн column-major индекс (`x * 10 + y`) юм.

## Deploy

Статик host дээр бүрэн ажиллана (`vercel.json` бэлэн). Railway/локалд зориулсан
жижиг Node server нь `/health` endpoint гаргадаг (`railway.json`).

## Production

| | |
| --- | --- |
| URL | https://usion-bloxorz-production-2f03.up.railway.app/ |
| Host | Railway — `usion-bloxorz` project/service (Uuganbayar's Projects), `npm start`, healthcheck `/health` |
| Domain port | 8080 — Railway `PORT`-той таарах ёстой, эс бөгөөс edge 502 өгнө |
| Usion service id | `bloxorz-3046b81f` (`service_type: game`, published) |
| Leaderboard | `enabled: true`, `order: desc` — оноо нь хүрсэн үе (1–33) |
| Icon | `/icon.png` (`npm run icon:build`-аар `cover.svg`-ээс үүсдэг) |

`usionthemobile` repo-д ямар ч өөрчлөлт ороогүй — тоглоом registry-д бүртгэгдсэн
тул платформ дээр гарч ирнэ.

Дахин deploy:

```bash
railway up -y -c --service usion-bloxorz
```

Бүртгэлийн мэдээллийг (нэр, тайлбар, URL, зураг) шинэчлэх. Token-ыг эх кодод бүү
бич:

```powershell
$env:USION_SERVICE_ID = 'bloxorz-3046b81f'
$env:USION_SERVICE_URL = 'https://usion-bloxorz-production-2f03.up.railway.app'
$env:USION_SERVICE_IMAGE = 'https://usion-bloxorz-production-2f03.up.railway.app/icon.png'
$env:USION_API_TOKEN = '<usion_sk_ token>'
npm run publish:service
Remove-Item Env:USION_API_TOKEN
```

`npm run publish:service -- --dry-run` нь token шаардахгүйгээр илгээх payload-ыг
шалгаж харуулна. Script нь `PUT /registry/services/my/<id>` рүү бичээд, дараа нь
нийтийн registry-с уншиж баталгаажуулдаг.

## Эх сурвалж

Level өгөгдлийг
[`jacobcoughenour/bloxorz_gba`](https://github.com/jacobcoughenour/bloxorz_gba)
төслийн `game/levels.json`-оос (commit
`8d552f867c06caa8bc9953eefa13ecb2bb9d8edf`, MIT) авсан. Тус port нь
эх Bloxorz-ийн бүх 33 үе болон ижил stage code-уудыг агуулдгаа баримтжуулсан.
