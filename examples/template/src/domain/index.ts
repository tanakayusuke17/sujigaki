// アプリ側の型（呼び出し元が書くもの。suji は生成しない）
// カタログの entities の ID と同じ名前で export する（別名にしたいときはカタログに type: を書く）

export type ServiceData = {
  id: string;
  name: string;
  updatedAt?: Date;
};

export type UserData = {
  id: string;
};
