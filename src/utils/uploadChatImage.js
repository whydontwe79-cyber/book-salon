import { supabase } from '../supabaseClient';

export async function uploadChatImage(file, roomId) {
  if (!file.type.startsWith('image/')) {
    throw new Error('이미지 파일만 올릴 수 있습니다.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('이미지는 5MB 이하로 올려 주세요.');
  }

  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
  const path = `${roomId}/${Date.now()}-${crypto.randomUUID()}.${ext}`;

  const { error } = await supabase.storage
    .from('salon-images')
    .upload(path, file, { cacheControl: '3600', upsert: false });

  if (error) throw error;

  const { data } = supabase.storage.from('salon-images').getPublicUrl(path);
  return data.publicUrl;
}