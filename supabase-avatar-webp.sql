-- MilkSec · 头像 bucket 仅允许 WebP
-- 后端上传前已经统一压缩为 256×256 WebP；这里再从 Storage 侧限制新上传的文件类型。
-- 只影响之后的新上传，旧头像文件仍可继续访问。在 Supabase SQL Editor 执行一次即可。

update storage.buckets
   set allowed_mime_types = array['image/webp']::text[]
 where id = 'images';
