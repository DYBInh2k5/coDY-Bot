import os
import pickle
import math
import re
from datetime import datetime


class Chatbot:
    def __init__(self, model_dir="models"):
        self.model_dir = model_dir
        self.chunks = []
        self.vocab = []
        self.idf = {}
        self.vectors = []
        self.history = []
        self._load()

    def _load(self):
        model_path = f"{self.model_dir}/model.pkl"
        if not os.path.exists(model_path):
            raise FileNotFoundError("Chưa có dữ liệu. Hãy chạy train.py trước!")
        with open(model_path, 'rb') as f:
            data = pickle.load(f)
        self.chunks = data['chunks']
        self.vocab = data['vocab']
        self.idf = data['idf']
        self.vectors = data['vectors']
        self.vocab_idx = {w: i for i, w in enumerate(self.vocab)}
        print(f"✅ Đã load {len(self.chunks)} chunks")

    def tokenize(self, text):
        return re.findall(r'\w+', text.lower())

    def query_vector(self, text):
        words = self.tokenize(text)
        tf = {}
        for w in words:
            tf[w] = tf.get(w, 0) + 1
        total = len(words) or 1
        vec = [0.0] * len(self.vocab)
        for w, cnt in tf.items():
            if w in self.vocab_idx:
                vec[self.vocab_idx[w]] = (cnt / total) * self.idf.get(w, 0)
        return vec

    def cosine_similarity(self, a, b):
        dot = sum(x * y for x, y in zip(a, b))
        norm_a = math.sqrt(sum(x * x for x in a))
        norm_b = math.sqrt(sum(x * x for x in b))
        if norm_a == 0 or norm_b == 0:
            return 0.0
        return dot / (norm_a * norm_b)

    def search(self, query, top_k=4):
        q_vec = self.query_vector(query)
        scores = []
        for i, vec in enumerate(self.vectors):
            score = self.cosine_similarity(q_vec, vec)
            scores.append((score, i))
        scores.sort(reverse=True)
        results = []
        seen_texts = set()
        for score, idx in scores[:top_k * 3]:
            text = self.chunks[idx]['text']
            if score > 0.01 and text not in seen_texts:
                results.append({
                    'text': text,
                    'file': self.chunks[idx]['file'],
                    'title': self.chunks[idx].get('title', ''),
                    'score': round(score * 100, 1)
                })
                seen_texts.add(text)
            if len(results) >= top_k:
                break
        return results

    def answer(self, query, top_k=3):
        ts = datetime.now().strftime("%H:%M")
        self.history.append({'role': 'user', 'content': query, 'time': ts})
        results = self.search(query, top_k)

        if not results:
            reply = "Xin lỗi, tôi không tìm thấy thông tin liên quan. Bạn có thể hỏi về kỹ năng, dự án, liên hệ, chứng chỉ hoặc sở thích của Võ Duy Bình."
            sources = []
        else:
            parts = []
            for r in results:
                if r['title']:
                    parts.append(f"[{r['title']}]\n{r['text']}")
                else:
                    parts.append(r['text'])
            reply = "\n\n".join(parts)
            sources = list({r['title'] for r in results if r['title']})

        self.history.append({'role': 'bot', 'content': reply, 'time': ts, 'sources': sources})
        return {'reply': reply, 'sources': sources, 'confidence': results[0]['score'] if results else 0}

    def get_history(self):
        return self.history

    def clear_history(self):
        self.history = []

    def get_stats(self):
        return {
            'chunks': len(self.chunks),
            'vocab_size': len(self.vocab),
            'messages': len(self.history)
        }
