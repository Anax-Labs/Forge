//! Program instruction handlers (one module per instruction).
//!
//! Phase 3 implements `initialize_repository` and `create_branch`. The
//! remaining modules are declared so the layout from §22 is stable and land in
//! their scheduled phases (see `phase_implementation.md`).

pub mod anchor_program_source;
pub mod create_branch;
pub mod create_commit;
pub mod create_tag;
pub mod delete_branch;
pub mod initialize_repository;
pub mod merge;
pub mod reset_branch;
pub mod set_branch_manifest;
pub mod transfer_repository;
pub mod update_branch;
pub mod update_permissions;

pub use anchor_program_source::AnchorProgramSource;
pub use create_branch::CreateBranch;
pub use create_commit::CreateCommit;
pub use create_tag::CreateTag;
pub use delete_branch::DeleteBranch;
pub use initialize_repository::InitializeRepository;
pub use merge::Merge;
pub use reset_branch::ResetBranch;
pub use set_branch_manifest::SetBranchManifest;
pub use transfer_repository::TransferRepository;
pub use update_branch::UpdateBranch;
pub use update_permissions::UpdatePermissions;
