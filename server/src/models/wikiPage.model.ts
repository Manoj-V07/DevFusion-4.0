import { Schema, model, Document, Types } from 'mongoose';

export interface IWikiVersion {
  title: string;
  content: string;
  updatedBy: Types.ObjectId;
  updatedAt: Date;
}

export interface IWikiPage extends Document {
  title: string;
  content: string;
  projectId: Types.ObjectId;
  authorId: Types.ObjectId;
  parentPageId?: Types.ObjectId; // Supporting nested wiki pages
  versionHistory: IWikiVersion[];
  createdAt: Date;
  updatedAt: Date;
}

const WikiVersionSchema = new Schema<IWikiVersion>({
  title: { type: String, required: true },
  content: { type: String, required: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  updatedAt: { type: Date, default: Date.now },
});

const WikiPageSchema = new Schema<IWikiPage>(
  {
    title: { type: String, required: true, trim: true },
    content: { type: String, default: '' },
    projectId: { type: Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    parentPageId: { type: Schema.Types.ObjectId, ref: 'WikiPage', index: true },
    versionHistory: { type: [WikiVersionSchema], default: [] },
  },
  { timestamps: true }
);

export const WikiPage = model<IWikiPage>('WikiPage', WikiPageSchema);
