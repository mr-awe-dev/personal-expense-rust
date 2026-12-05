use pet_api::main_entry;

#[tokio::main]
async fn main() -> std::process::ExitCode {
    main_entry().await
}
