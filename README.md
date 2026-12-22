# Our Time Together

เว็บครบรอบที่เล่าความทรงจำผ่านวัตถุบนโต๊ะไม้ โปรเจกเตอร์ และจดหมาย ใช้สื่อจริงจาก assets/public/media/ โดยอ้างอิงจาก assets/public/content/memories.json

## เปิดบนเครื่อง

ใช้ Node.js 22.13 ขึ้นไปและเบราว์เซอร์ที่รองรับ WebGL 2

    npm ci
    npm run dev

## เผยแพร่บน GitHub Pages

1. แตก ZIP แล้วเปิด Terminal ในโฟลเดอร์ anniversary
2. ใช้ Git CLI push ไฟล์ในโฟลเดอร์ไปยังสาขา main ของ repository ใหม่ รวม assets/public/media/ ด้วย
3. ใน GitHub เลือก Settings → Pages → Build and deployment → Source → GitHub Actions
4. เปิด Actions → Publish Our Time Together → Run workflow เมื่อเสร็จ ลิงก์เว็บไซต์จะปรากฏใน Settings → Pages

เวิร์กโฟลว์ติดตั้ง dependencies รัน tests สร้าง dist/ และเผยแพร่ทั้งเว็บพร้อมสื่อจริงบน GitHub Pages เมื่อแก้ไขเว็บ ให้ push โค้ดแล้วกด Run workflow อีกครั้ง สื่อและข้อความเข้าถึงได้จากเว็บไซต์สาธารณะ

## ตรวจในเครื่อง

    npm test
    npm run build
    npm run preview

ฟอนต์ Mali โหลดผ่าน CSS import ดู LICENSE สำหรับสิทธิ์ใช้งาน
