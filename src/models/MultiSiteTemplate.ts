import mongoose, { Schema, Model, InferSchemaType } from 'mongoose';

// Explicit sub-schemas ({ _id: false }) so Mongoose never mis-interprets
// nested keys or generates unnecessary sub-document ObjectIds.
export const MasterDataItemSchema = new Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 120 },
    active: { type: Boolean, default: true },
  },
  { _id: false },
);

export const MultiSiteEnabledDimensionsSchema = new Schema(
  {
    applications: { type: Boolean, default: true },
    departments: { type: Boolean, default: true },
    sites: { type: Boolean, default: true },
    categories: { type: Boolean, default: true },
    classifications: { type: Boolean, default: true },
    sizes: { type: Boolean, default: true },
    strategyCategories: { type: Boolean, default: true },
  },
  { _id: false },
);

export const MultiSiteMasterDataSchema = new Schema(
  {
    applications: { type: [MasterDataItemSchema], default: [] },
    departments: { type: [MasterDataItemSchema], default: [] },
    sites: { type: [MasterDataItemSchema], default: [] },
    categories: { type: [MasterDataItemSchema], default: [] },
    classifications: { type: [MasterDataItemSchema], default: [] },
    sizes: { type: [MasterDataItemSchema], default: [] },
    strategyCategories: { type: [MasterDataItemSchema], default: [] },
  },
  { _id: false },
);

const MultiSiteTemplateSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: '', maxlength: 500 },
    enabledDimensions: { type: MultiSiteEnabledDimensionsSchema, default: () => ({}) },
    masterData: { type: MultiSiteMasterDataSchema, default: () => ({}) },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    createdByName: { type: String, default: '' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedByName: { type: String, default: '' },
  },
  { timestamps: true },
);

MultiSiteTemplateSchema.index({ name: 1 }, { unique: true });
MultiSiteTemplateSchema.index({ updatedAt: -1 });

export type MultiSiteTemplateDoc = InferSchemaType<typeof MultiSiteTemplateSchema> & {
  _id: mongoose.Types.ObjectId;
};

export const MultiSiteTemplate: Model<MultiSiteTemplateDoc> =
  (mongoose.models.MultiSiteTemplate as Model<MultiSiteTemplateDoc>) ||
  mongoose.model<MultiSiteTemplateDoc>('MultiSiteTemplate', MultiSiteTemplateSchema);
